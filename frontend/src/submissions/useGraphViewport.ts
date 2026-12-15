import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from "react";
import { actualZoom, userZoom, userZoomForScale, focalPoint, focalScroll } from "../puzzle/viewport";
import { relativeRect } from "../puzzle/geometry";
/** Read-only boards should use the available canvas rather than leave a small graph at 100%. */
// Presentation boards are read-only, so they can grow substantially beyond the
// interactive-board zoom ceiling when a compact graph needs to fill a wide canvas.
const PRESENTATION_MAX_SCALE = 1.5;
interface View {
    fit: number;
    user: number;
    width: number;
    height: number;
    fitted: boolean;
}
interface Saved {
    view: View;
    left: number;
    top: number;
}
function read(key: string): Saved | null {
    try {
        const value = JSON.parse(sessionStorage.getItem(key) || "null") as Saved | null;
        if (value?.view.fitted && [value.view.fit, value.view.user, value.view.width, value.view.height, value.left, value.top].every(Number.isFinite) && value.view.fit >= .01 && value.view.fit <= PRESENTATION_MAX_SCALE && value.view.user >= 0 && value.view.user <= 1 && value.view.width > 0 && value.view.height > 0)
            return value;
    }
    catch { /* Optional storage. */ }
    return null;
}
// Geometry is derived, and viewport metadata never writes into proposal data.
export function useGraphViewport(root: RefObject<HTMLElement | null>, identity: string, kind: "selected" | "submission" | "lens" | "story" | "aggregate", revision: unknown, natural?: {
    width: number;
    height: number;
}) {
    // Version the cache so boards saved with the old 1× / 2800px canvas are
    // measured again instead of restoring their unused right-side space.
    const key = `mosaic:submission-viewport:width-fit-v3:${identity}`;
    const [initial] = useState(() => kind === "aggregate" ? null : read(key));
    const [view, setView] = useState<View>(() => initial?.view || { fit: 1, user: 0, width: natural?.width || (kind === "selected" ? 956 : 1024), height: natural?.height || (kind === "selected" ? 1 : 720), fitted: false });
    // A native screen can accept input before its first measurement frame.
    // Retain that requested percentage until fit is known rather than dropping it.
    const pendingUser = useRef<number | null>(null);
    const live = useRef(view);
    live.current = view;
    const scroll = useRef({ left: initial?.left || 0, top: initial?.top || 0 });
    const pendingRestore = useRef(true);
    const wasVisible = useRef(false);
    const focus = useRef<ReturnType<typeof focalPoint> | null>(null);
    const pan = useRef<{
        id: number;
        x: number;
        y: number;
        left: number;
        top: number;
    } | null>(null);
    const [panning, setPanning] = useState(false);
    const clickTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const suppressClick = useRef(false);
    const frame = useRef(0), wheelFrame = useRef(0);
    const pendingWheel = useRef<{
        delta: number;
        x: number;
        y: number;
    } | null>(null);
    const nodes = () => ({ viewport: root.current?.querySelector<HTMLElement>("[data-native-graph-viewport]"), content: root.current?.querySelector<HTMLElement>("[data-native-graph-content]") });
    const save = () => {
        if (!live.current.fitted)
            return;
        try {
            sessionStorage.setItem(key, JSON.stringify({ view: live.current, ...scroll.current }));
        }
        catch { /* Best effort. */ }
    };
    const layout = () => {
        const { viewport, content } = nodes();
        if (!viewport?.clientWidth || !viewport.clientHeight || !content) {
            wasVisible.current = false;
            return;
        }
        if (pan.current)
            return;
        if (!wasVisible.current && live.current.fitted) {
            viewport.scrollLeft = scroll.current.left;
            viewport.scrollTop = scroll.current.top;
        }
        wasVisible.current = true;
        const old = live.current;
        const scale = actualZoom(old.fit, old.user);
        const bounds = content.getBoundingClientRect();
        const clusters = [...content.querySelectorAll<HTMLElement>(".mp-submission-board-cluster, .mp-submission-loose-piece")].map(el => relativeRect(el.getBoundingClientRect(), bounds, scale));
        // Canvas dimensions follow the graph bounds. The previous 2800px floor made
        // compact solution, aggregate, and lens boards appear in a tiny left column.
        // The cards establish the initial layout, then the routed SVG geometry
        // establishes the final frame. A detoured connector can legitimately
        // extend beyond its source/target cards; include that final extent so a
        // reference board never clips a clear route at the viewport edge.
        let routedWidth = 0, routedHeight = 0;
        const svg = kind === "aggregate" ? null : content.querySelector<SVGGraphicsElement>("svg");
        try {
            const box = svg?.getBBox();
            if (box) {
                routedWidth = Math.max(0, Math.ceil(box.x + box.width + 48));
                routedHeight = Math.max(0, Math.ceil(box.y + box.height + 48));
            }
        }
        catch { /* Hidden SVGs can reject measurement until their next frame. */ }
        const cardWidth = Math.ceil(Math.max(kind === "selected" ? 956 : 1, ...clusters.map(r => r.left + r.width + 48)));
        const cardHeight = Math.ceil(Math.max(kind === "selected" ? 1 : 1, ...clusters.map(r => r.top + r.height + 48)));
        const width = Math.max(natural?.width || 0, cardWidth, routedWidth);
        const height = kind === "story"
            ? content.querySelector<HTMLElement>(".story-review-rows")?.offsetHeight || 1
            : Math.max(natural?.height || 0, cardHeight, routedHeight);
        let fit = old.fit;
        if (!old.fitted || old.user === 0) {
            // Legacy aggregate fit runs after edge-label measurement. Unpositioned
            // labels still sit at CSS defaults and must not expand the first fit bounds.
            if (kind === "submission" && [...content.querySelectorAll<HTMLElement>(".argument-edge-label")].some(label => !label.style.left || !label.style.top))
                return;
            if (kind === "aggregate")
                fit = Math.max(.01, Math.min(1.25, (viewport.clientWidth-16)/width, (viewport.clientHeight-16)/height));
            else if (kind === "story")
                fit = Math.max(.8, Math.min(1.2, (viewport.clientWidth - 12) / width));
            else if (kind === "lens")
                // Generated lenses often have many rows. Fit to the width and let
                // the viewport scroll vertically, rather than shrinking every node
                // to fit the full height and leaving a narrow graph at the left.
                fit = Math.max(.01, Math.min(PRESENTATION_MAX_SCALE, (viewport.clientWidth - 48) / width));
            else {
                const elements = kind === "selected" ? [content.querySelector(".event-graph-cluster")].filter((el): el is Element => !!el) : [...content.querySelectorAll(".event-action-node, .argument-branch > .argument-node, .argument-edge-label")];
                const rects = elements.map(el => relativeRect(el.getBoundingClientRect(), bounds, scale)).filter(r => r.width && r.height);
                if (!rects.length)
                    return;
                const left = Math.min(...rects.map(r => r.left)), top = Math.min(...rects.map(r => r.top));
                const right = Math.max(...rects.map(r => r.left + r.width)), bottom = Math.max(...rects.map(r => r.top + r.height));
                // `width` is the actual canvas extent, while `right` catches
                // absolutely positioned labels. Fit whichever reaches farther.
                const horizontalFit = (viewport.clientWidth - 64) / Math.max(1, width, right);
                // Submission/aggregate boards are read-only presentations. Their
                // height can grow and scroll; their width must stay full and legible.
                fit = Math.max(.01, Math.min(PRESENTATION_MAX_SCALE, horizontalFit));
                if (!initial)
                    scroll.current = { left: Math.max(0, (left + right) / 2 * fit - viewport.clientWidth / 2), top: kind === "selected" ? 0 : Math.max(0, (top + bottom) / 2 * fit - viewport.clientHeight / 2) };
            }
        }
        const next = { ...old, user: pendingUser.current ?? old.user, fit, width, height, fitted: true };
        pendingUser.current = null;
        if (JSON.stringify(next) !== JSON.stringify(old)) {
            live.current = next;
            setView(next);
        }
    };
    const layoutRef = useRef(layout);
    layoutRef.current = layout;
    const schedule = () => {
        if (!frame.current)
            frame.current = requestAnimationFrame(() => { frame.current = 0; layoutRef.current(); });
    };
    const change = (value: number, client?: {
        x: number;
        y: number;
    }) => {
        const { viewport } = nodes();
        if (!viewport?.clientWidth || pan.current)
            return;
        if (!live.current.fitted) {
            pendingUser.current = userZoom(value);
            schedule();
            return;
        }
        const old = live.current;
        const user = userZoom(value);
        if (user === old.user)
            return;
        focus.current ||= focalPoint(viewport.getBoundingClientRect(), viewport.clientWidth, viewport.clientHeight, { x: viewport.scrollLeft, y: viewport.scrollTop }, actualZoom(old.fit, old.user), client);
        const next = { ...old, user };
        live.current = next;
        setView(next);
    };
    const changeRef = useRef(change);
    changeRef.current = change;
    const stop = () => {
        const old = pan.current;
        if (!old)
            return;
        pan.current = null;
        setPanning(false);
        document.body.classList.remove("board-panning");
        if (suppressClick.current) {
            clearTimeout(clickTimer.current);
            clickTimer.current = setTimeout(() => { suppressClick.current = false; }, 100);
        }
        const { viewport } = nodes();
        if (viewport?.hasPointerCapture(old.id))
            viewport.releasePointerCapture(old.id);
        schedule();
    };
    const stopRef = useRef(stop);
    stopRef.current = stop;
    useLayoutEffect(() => {
        const { viewport, content } = nodes();
        if (!viewport || !content)
            return;
        const observer = new ResizeObserver(schedule);
        observer.observe(viewport);
        content.querySelectorAll(".story-review-rows,.story-event-grid,.mp-submission-board-cluster,.mp-graph-combined-container").forEach(el => observer.observe(el));
        // Routed paths change their `d` attribute without changing the SVG's CSS
        // box. Watch those final geometry updates so the stage is resized after
        // arrows and labels have been laid out.
        const mutations = new MutationObserver(schedule);
        mutations.observe(content, { subtree: true, childList: true, attributes: true, attributeFilter: ["d", "x", "y", "style"] });
        const wheel = (event: WheelEvent) => {
            event.preventDefault();
            if (pan.current)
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
                if (next)
                    changeRef.current(userZoomForScale(live.current.fit, actualZoom(live.current.fit, live.current.user) * Math.exp(-next.delta * .0015)), { x: next.x, y: next.y });
            });
        };
        const blur = () => stopRef.current();
        const escape = (event: KeyboardEvent) => {
            if (event.key === "Escape")
                blur();
        };
        viewport.addEventListener("wheel", wheel, { passive: false });
        window.addEventListener("blur", blur);
        document.addEventListener("keydown", escape);
        schedule();
        return () => { save(); blur(); observer.disconnect(); mutations.disconnect(); viewport.removeEventListener("wheel", wheel); window.removeEventListener("blur", blur); document.removeEventListener("keydown", escape); cancelAnimationFrame(frame.current); cancelAnimationFrame(wheelFrame.current); frame.current = wheelFrame.current = 0; clearTimeout(clickTimer.current); };
    }, [identity]);
    useLayoutEffect(() => { schedule(); }, [revision, natural?.width, natural?.height]);
    useLayoutEffect(() => {
        if (!live.current.fitted)
            schedule();
    });
    useLayoutEffect(() => {
        const { viewport } = nodes();
        if (!viewport?.clientWidth || !view.fitted)
            return;
        if (focus.current) {
            const next = focalScroll(focus.current, actualZoom(view.fit, view.user));
            focus.current = null;
            viewport.scrollLeft = next.x;
            viewport.scrollTop = next.y;
        }
        else if (pendingRestore.current) {
            viewport.scrollLeft = scroll.current.left;
            viewport.scrollTop = scroll.current.top;
            pendingRestore.current = false;
        }
        scroll.current = { left: viewport.scrollLeft, top: viewport.scrollTop };
        save();
    }, [view]);
    const finish = (event: PointerEvent) => {
        if (pan.current?.id === event.pointerId)
            stop();
    };
    const scale = actualZoom(view.fit, view.user);
    const fitToView = () => {
        const { viewport } = nodes();
        if (!viewport) return;
        focus.current = null;
        scroll.current = {left:0,top:0};
        viewport.scrollTop = viewport.scrollLeft = 0;
        pendingUser.current = 0;
        live.current = {...live.current, user:0, fitted:false};
        layoutRef.current();
    };
    return { view, scale, panning, fitToView, change: (value: number) => changeRef.current(value), stageStyle: { width: Math.ceil(view.width * scale), height: Math.ceil(view.height * scale) }, contentStyle: { width: view.width, minWidth: view.width, height: view.height, minHeight: view.height, ...(kind === "lens" || kind === "story" || kind === "aggregate" ? { transform: `scale(${scale})`, transformOrigin: "top left" } : { "--submission-board-zoom": scale }) } as CSSProperties,
        handlers: { onClickCapture: (event: React.MouseEvent<HTMLDivElement>) => {
                if (suppressClick.current) {
                    event.preventDefault();
                    event.stopPropagation();
                    suppressClick.current = false;
                }
            }, onScroll: (event: React.UIEvent<HTMLDivElement>) => {
                if (event.currentTarget.clientWidth && live.current.fitted) {
                    scroll.current = { left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop };
                    save();
                }
            }, onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
                if (event.button !== 0 || pan.current || (event.target as Element).closest("button,input,select,textarea,a"))
                    return;
                event.preventDefault();
                suppressClick.current = false;
                setPanning(true);
                document.body.classList.add("board-panning");
                pan.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop };
                event.currentTarget.setPointerCapture(event.pointerId);
            }, onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
                const old = pan.current;
                if (!old || old.id !== event.pointerId)
                    return;
                if (Math.abs(event.clientX - old.x) > 2 || Math.abs(event.clientY - old.y) > 2)
                    suppressClick.current = true;
                event.currentTarget.scrollLeft = old.left - (event.clientX - old.x);
                event.currentTarget.scrollTop = old.top - (event.clientY - old.y);
            }, onPointerUp: finish, onPointerCancel: finish, onLostPointerCapture: finish },
    };
}
