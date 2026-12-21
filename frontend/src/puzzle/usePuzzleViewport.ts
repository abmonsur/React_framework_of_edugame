import { useLayoutEffect, useMemo, useRef, useState, type RefObject, type CSSProperties, type PointerEvent } from "react";
import type { Connector, Geometry, Viewport } from "./types";
import { measureGraph } from "./measureGraph";
import { actualZoom, focalPoint, focalScroll, MAX_SCALE, userZoom, userZoomForScale } from "./viewport";
interface View {
    fit: number;
    user: number;
    width: number;
    height: number;
    fitted: boolean;
    /** Solution board only: event clusters per row, and where the centred cluster grid sits on the board. */
    columns?: number;
    left?: number;
    top?: number;
}
interface Saved {
    view: View;
    left: number;
    top: number;
}
const INITIAL: View = { fit: 1, user: 0, width: 2800, height: 2800, fitted: false };
// Only viewport metadata is cached; the puzzle draft remains the sole graph authority.
function cacheKey(identity: string, namespace: string) {
    let hash = 2166136261;
    for (let i = 0; i < identity.length; i++)
        hash = Math.imul(hash ^ identity.charCodeAt(i), 16777619);
    return `mosaic:${namespace}-viewport:${identity.split(":").slice(0, 3).join(":")}:${hash >>> 0}`;
}
function read(key: string): Saved | null {
    try {
        const saved = JSON.parse(sessionStorage.getItem(key) || "null") as Saved | null;
        if (saved?.view.fitted && [saved.view.fit, saved.view.user, saved.view.width, saved.view.height, saved.left, saved.top].every(Number.isFinite)
            && saved.view.fit >= .01 && saved.view.fit <= MAX_PRESENTATION_SCALE && saved.view.user >= 0 && saved.view.user <= 1 && saved.view.width > 0 && saved.view.height > 0)
            return saved;
    }
    catch { /* Storage can be unavailable. */ }
    return null;
}
const SOLUTION_GAP = 28, SOLUTION_PADDING = 28;
// Solution boards are read-only: enlarging a compact solution is preferable to
// reserving a large, empty right side of the canvas.
const MAX_PRESENTATION_SCALE = 1.5;
const solutionFit = (viewport: { width: number; height: number }, content: { width: number; height: number }) => Math.max(.01, Math.min(MAX_PRESENTATION_SCALE, (viewport.width - 48) / content.width));
/** Number of columns that keeps any reference-board collection as square as possible. */
export function referenceGridColumns(count: number) {
    return Math.max(1, Math.ceil(Math.sqrt(Math.max(1, count))));
}
/** Size of the solution grid with `columns` clusters per row. */
export function solutionGrid(count: number, columns: number, cluster: { width: number; height: number }) {
    const rows = Math.ceil(count / columns);
    return { width: columns * cluster.width + (columns - 1) * SOLUTION_GAP + 2 * SOLUTION_PADDING, height: rows * cluster.height + (rows - 1) * SOLUTION_GAP + 2 * SOLUTION_PADDING };
}
/**
 * Fill the available width with as many readable columns as possible. Height is based
 * on one row here so additional rows grow the canvas instead of shrinking the whole board.
 */
export function bestSolutionColumns(count: number, cluster: { width: number; height: number }, viewport: { width: number; height: number }) {
    const columns = referenceGridColumns(count);
    return { columns, fit: solutionFit(viewport, solutionGrid(count, columns, cluster)) };
}
// Lay solution clusters out at a readable size and let the canvas grow downward. This
// preserves a real scroll range as more solution pieces are imported.
function solutionLayout(board: HTMLElement, viewport: HTMLElement, current: View): View | null {
    const clusters = [...board.querySelectorAll<HTMLElement>(".event-graph-cluster")];
    const gridElement = board.querySelector<HTMLElement>(".story-event-grid");
    if (!clusters.length || !gridElement) return null;
    const cluster = { width: Math.max(...clusters.map(element => element.offsetWidth)), height: Math.max(...clusters.map(element => element.offsetHeight)) };
    if (!cluster.width || !cluster.height) return null;
    const best = bestSolutionColumns(clusters.length, cluster, { width: viewport.clientWidth, height: viewport.clientHeight });
    const { fit, columns } = best;
    const estimate = solutionGrid(clusters.length, columns, cluster);
    const rendered = Math.abs(gridElement.offsetWidth - estimate.width) < 2;
    const content = rendered ? { width: Math.max(estimate.width, gridElement.offsetWidth), height: Math.max(estimate.height, gridElement.offsetHeight) } : estimate;
    // Measure after connectors are routed. Their detours and edge-label pills are
    // part of the reference presentation, so the solution frame must grow with
    // them instead of clipping at the original card-grid dimensions.
    try {
        const routed = board.querySelector<SVGGraphicsElement>("svg")?.getBBox();
        if (routed) {
            content.width = Math.max(content.width, Math.ceil(routed.x + routed.width + SOLUTION_PADDING));
            content.height = Math.max(content.height, Math.ceil(routed.y + routed.height + SOLUTION_PADDING));
        }
    }
    catch { /* A hidden SVG is measured on the next visible layout frame. */ }
    const scale = actualZoom(fit, current.user);
    const width = Math.ceil(Math.max(Math.floor(viewport.clientWidth / scale), content.width));
    const height = Math.ceil(Math.max(Math.floor(viewport.clientHeight / scale), content.height));
    return { ...current, fit, columns, width, height, fitted: true, left: Math.round((width - content.width) / 2), top: Math.round((height - content.height) / 2) };
}
export function usePuzzleViewport(root: RefObject<HTMLElement | null>, identity: string, solution: boolean, changed: unknown, connector: Connector | null, visible: boolean, interaction: (active: boolean) => void, namespace = "private") {
    const interactionRef = useRef(interaction);
    interactionRef.current = interaction;
    // The solution layout cache is versioned because older entries fitted the entire
    // solution into one non-scrollable viewport.
    const key = useMemo(() => cacheKey(identity, solution ? `${namespace}-solution-scroll-v5` : `${namespace}-width-fit-v3`), [identity, namespace, solution]);
    // Solution views cached before the centred column layout existed are re-fitted.
    const [initial] = useState(() => { const saved = read(key); return solution && !saved?.view.columns ? null : saved; });
    const [view, setView] = useState<View>(() => initial?.view || INITIAL);
    const [geometry, setGeometry] = useState<Geometry>({ viewBox: "", edges: [] });
    const live = useRef(view);
    live.current = view;
    const scroll = useRef({ left: initial?.left || 0, top: initial?.top || 0 });
    const active = useRef(false);
    const pan = useRef<{
        id: number;
        x: number;
        y: number;
        left: number;
        top: number;
    } | null>(null);
    const pendingFocus = useRef<{
        focus: ReturnType<typeof focalPoint>;
        left: number;
        top: number;
    } | null>(null);
    const restore = useRef(true);
    const frame = useRef(0);
    const wheelFrame = useRef(0);
    const pendingWheel = useRef<{
        delta: number;
        x: number;
        y: number;
    } | null>(null);
    const api = useRef<Viewport | null>(null);
    const connectorRef = useRef(connector);
    connectorRef.current = connector;
    const nodes = () => ({ board: root.current?.querySelector<HTMLElement>("[data-puzzle-board]"), viewport: root.current?.querySelector<HTMLElement>("[data-puzzle-viewport]") });
    const save = () => { if (!live.current.fitted)
        return; try {
        sessionStorage.setItem(key, JSON.stringify({ view: live.current, ...scroll.current }));
    }
    catch { /* Best effort, never blocks gameplay. */ } };
    const measure = () => {
        const { board } = nodes();
        if (!board)
            return;
        if (board.hasAttribute("data-story-pairs")) return;
        const next = measureGraph(board, actualZoom(live.current.fit, live.current.user), connectorRef.current);
        if (next)
            setGeometry(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
    };
    const layout = () => {
        const { board, viewport } = nodes();
        if (!board || !viewport?.clientWidth || !viewport.clientHeight)
            return;
        // Preserve the fit baseline and canvas dimensions throughout an owned gesture.
        if (active.current || pan.current) {
            measure();
            return;
        }
        const grid = !solution && board.querySelector<HTMLElement>(".story-event-grid");
        const current = live.current;
        if (solution) {
            const solved = solutionLayout(board, viewport, current);
            if (solved) {
                if (JSON.stringify(solved) !== JSON.stringify(current)) {
                    live.current = solved;
                    setView(solved);
                }
                else
                    measure();
                return;
            }
        }
        const scale = actualZoom(current.fit, current.user);
        let fit = current.fit;
        let contentWidth = 0;
        let contentHeight = 0;
        if (grid) {
            contentWidth = grid.offsetWidth;
            contentHeight = grid.offsetHeight;
        }
        else {
            const boardBounds = board.getBoundingClientRect();
            const rects = [...board.querySelectorAll(".argument-piece.board-piece, .story-midpoint, .event-action-node, .argument-branch > .argument-node, .argument-edge-label")].map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
            if (rects.length) {
                // Include each positioned element's offset from the actual board
                // origin. Measuring only the span can make a board look wide but
                // still put its rightmost card outside the viewport.
                contentWidth = Math.max(...rects.map(r => (r.right - boardBounds.left) / scale)) + 24;
                contentHeight = Math.max(...rects.map(r => (r.bottom - boardBounds.top) / scale)) + 24;
            }
        }
        if (!contentWidth || !contentHeight)
            return;
        // All board modes use their available width first. Taller graphs extend
        // downward and scroll instead of shrinking into a narrow left column.
        if (!current.fitted || current.user === 0)
            fit = Math.max(.01, Math.min(MAX_PRESENTATION_SCALE, (viewport.clientWidth - 48) / contentWidth));
        if (board.hasAttribute("data-story-pairs")) fit = Math.max(.7, Math.min(1,fit));
        const fittedZoom = actualZoom(fit, current.user);
        const width = Math.ceil(Math.max(board.hasAttribute("data-story-pairs") ? 2800 : 0, contentWidth, viewport.clientWidth / fittedZoom));
        const height = Math.ceil(Math.max(board.hasAttribute("data-story-pairs") ? 2800 : 0, contentHeight, viewport.clientHeight / fittedZoom));
        const next = { ...current, fit, width, height, fitted: true };
        if (JSON.stringify(next) !== JSON.stringify(current)) {
            live.current = next;
            setView(next);
        }
        else
            measure();
    };
    const layoutRef = useRef(layout);
    layoutRef.current = layout;
    const schedule = () => { if (!frame.current)
        frame.current = requestAnimationFrame(() => { frame.current = 0; layoutRef.current(); }); };
    const zoomUser = (value: number, options: Record<string, unknown> = {}) => {
        const { viewport } = nodes();
        if (!viewport?.clientHeight || active.current || pan.current || !live.current.fitted)
            return;
        const old = live.current;
        const next = { ...old, user: userZoom(value) };
        if (next.user === old.user)
            return;
        pendingFocus.current ||= { focus: focalPoint(viewport.getBoundingClientRect(), viewport.clientWidth, viewport.clientHeight, { x: viewport.scrollLeft, y: viewport.scrollTop }, actualZoom(old.fit, old.user), { x: Number(options.clientX), y: Number(options.clientY) }), left: viewport.scrollLeft, top: viewport.scrollTop };
        live.current = next;
        setView(next);
    };
    const zoomRef = useRef(zoomUser);
    zoomRef.current = zoomUser;
    const cancelPan = () => { const old = pan.current; if (!old)
        return; pan.current = null; interactionRef.current(false); const { viewport } = nodes(); if (viewport?.hasPointerCapture(old.id))
        viewport.releasePointerCapture(old.id); document.body.classList.remove("board-panning"); schedule(); };
    const cancelRef = useRef(cancelPan);
    cancelRef.current = cancelPan;
    useLayoutEffect(() => {
        api.current = { layout: schedule, dispose: () => { }, zoom: () => actualZoom(live.current.fit, live.current.user), setZoom: (scale, options) => zoomRef.current(userZoomForScale(live.current.fit, Math.max(.01, Math.min(MAX_SCALE, Number(scale) || .01))), options), interaction: value => { if (value && pan.current)
                return false; active.current = value; if (!value)
                schedule(); return true; } };
        const { board, viewport } = nodes();
        if (!board || !viewport)
            return;
        const wheel = (event: WheelEvent) => {
            event.preventDefault();
            if (active.current || pan.current)
                return;
            if (!event.ctrlKey && !event.metaKey) {
                viewport.scrollLeft += event.deltaX;
                viewport.scrollTop += event.deltaY;
                return;
            }
            const delta = event.deltaY * (event.deltaMode === 1 ? 30 : event.deltaMode === 2 ? viewport.clientHeight : 1);
            pendingWheel.current = { delta: (pendingWheel.current?.delta || 0) + delta, x: event.clientX, y: event.clientY };
            if (wheelFrame.current)
                return;
            wheelFrame.current = requestAnimationFrame(() => {
                wheelFrame.current = 0;
                const next = pendingWheel.current;
                pendingWheel.current = null;
                if (!next)
                    return;
                zoomRef.current(userZoomForScale(live.current.fit, actualZoom(live.current.fit, live.current.user) * Math.exp(-next.delta * .0015)), { clientX: next.x, clientY: next.y });
            });
        };
        const resize = new ResizeObserver(schedule);
        resize.observe(viewport);
        const grid = root.current?.querySelector(".story-event-grid");
        if (grid)
            resize.observe(grid);
        const mutations = new MutationObserver(schedule);
        mutations.observe(board, { subtree: true, childList: true, attributes: true, attributeFilter: ["d", "x", "y", "style"] });
        const cancel = () => cancelRef.current();
        const escape = (event: KeyboardEvent) => { if (event.key === "Escape")
            cancel(); };
        viewport.addEventListener("wheel", wheel, { passive: false });
        window.addEventListener("resize", schedule);
        window.addEventListener("blur", cancel);
        document.addEventListener("keydown", escape);
        schedule();
        const dispose = () => { save(); cancel(); resize.disconnect(); mutations.disconnect(); viewport.removeEventListener("wheel", wheel); window.removeEventListener("resize", schedule); window.removeEventListener("blur", cancel); document.removeEventListener("keydown", escape); cancelAnimationFrame(frame.current); cancelAnimationFrame(wheelFrame.current); frame.current = 0; wheelFrame.current = 0; pendingWheel.current = null; api.current = null; };
        api.current.dispose = dispose;
        return dispose;
    }, [identity, solution]);
    useLayoutEffect(() => {
        const { board, viewport } = nodes();
        if (!board || !viewport?.clientHeight || !view.fitted)
            return;
        const focus = pendingFocus.current;
        pendingFocus.current = null;
        if (focus && !pan.current && Math.abs(viewport.scrollLeft - focus.left) < 1 && Math.abs(viewport.scrollTop - focus.top) < 1) {
            const point = focalScroll(focus.focus, actualZoom(view.fit, view.user));
            viewport.scrollLeft = point.x;
            viewport.scrollTop = point.y;
        }
        else if (restore.current) {
            const saved = read(key);
            if (saved) {
                viewport.scrollLeft = saved.left;
                viewport.scrollTop = saved.top;
            }
            else if (solution) {
                const rects = [...board.querySelectorAll(".event-action-node, .argument-branch > .argument-node")].map(el => el.getBoundingClientRect());
                if (rects.length) {
                    const bounds = viewport.getBoundingClientRect();
                    viewport.scrollLeft += (Math.min(...rects.map(r => r.left)) + Math.max(...rects.map(r => r.right))) / 2 - bounds.left - viewport.clientWidth / 2;
                    viewport.scrollTop += (Math.min(...rects.map(r => r.top)) + Math.max(...rects.map(r => r.bottom))) / 2 - bounds.top - viewport.clientHeight / 2;
                }
            }
            restore.current = false;
        }
        scroll.current = { left: viewport.scrollLeft, top: viewport.scrollTop };
        save();
        measure();
    }, [view]);
    useLayoutEffect(() => { schedule(); }, [changed, connector?.x, connector?.y, connector?.argumentId]);
    useLayoutEffect(() => {
        if (!visible) {
            cancelPan();
            return;
        }
        let second = 0;
        const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => { const { viewport } = nodes(); if (!viewport?.clientHeight)
            return; viewport.scrollLeft = scroll.current.left; viewport.scrollTop = scroll.current.top; schedule(); }); });
        return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
    }, [visible]);
    const finish = (event: PointerEvent) => { if (pan.current?.id === event.pointerId)
        cancelPan(); };
    const scale = actualZoom(view.fit, view.user);
    const boardStyle = { ...(view.columns ? { "--solution-columns": view.columns, "--solution-left": `${view.left || 0}px`, "--solution-top": `${view.top || 0}px` } : {}), "--board-zoom": scale, "--argument-bank-height": "0px", "--board-width": `${view.width}px`, "--board-height": `${view.height}px`, "--board-size": `${Math.max(view.width, view.height)}px`, width: view.width, minWidth: view.width, height: view.height, minHeight: view.height } as CSSProperties;
    return { api, geometry, boardStyle, stageStyle: { width: view.width * scale, height: view.height * scale }, fit: view.fit, user: view.user,
        zoomUser: (value: number) => zoomRef.current(value),
        scrolled: (element: HTMLElement) => { if (element.clientHeight && live.current.fitted) {
            scroll.current = { left: element.scrollLeft, top: element.scrollTop };
            save();
            schedule();
        } },
        panHandlers: { onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
                const target = event.target as Element;
                if (event.button !== 0 || active.current || pan.current || !(target instanceof Element))
                    return;
                if (target.closest("a,button,input,select,textarea,.disconnect-connection-button") || !solution && target.closest(".story-midpoint,.grid-event-cluster,.puzzle-event-card,.argument-piece,.argument-node,.dropzone,.argument-edge-label,.argument-edge-line"))
                    return;
                event.preventDefault();
                interactionRef.current(true);
                pan.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop };
                event.currentTarget.setPointerCapture(event.pointerId);
                document.body.classList.add("board-panning");
            }, onPointerMove: (event: PointerEvent<HTMLDivElement>) => { const current = pan.current; if (!current || current.id !== event.pointerId)
                return; event.currentTarget.scrollLeft = current.left - (event.clientX - current.x); event.currentTarget.scrollTop = current.top - (event.clientY - current.y); }, onPointerUp: finish, onPointerCancel: finish, onLostPointerCapture: finish }
    };
}
