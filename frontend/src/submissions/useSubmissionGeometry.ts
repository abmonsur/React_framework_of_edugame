import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { connectionAnchorPoint, relativeRect, rectCenter, type Rect, type Point } from "../puzzle/geometry";
import { contributorPath, routedSubmissionCurve } from "./geometry";
import type { Contributor } from "./types";
export interface EdgeSpec {
    id: string;
    key: string;
    role: string;
    label: string;
    contributors?: Contributor[];
    placementTarget?: string;
    targetPieceId?: string;
    targetValue?: string;
    groupKey?: string;
}
export function useSubmissionGeometry(root: RefObject<HTMLElement | null>, scale: number, specs: EdgeSpec[], revision: unknown) {
    const [geometry, setGeometry] = useState<{
        paths: Record<string, string[]>;
        labels: Record<string, Point>;
    }>({ paths: {}, labels: {} });
    const latest = useRef({ scale, specs });
    latest.current = { scale, specs };
    const measure = () => {
        const content = root.current?.querySelector<HTMLElement>("[data-native-graph-content]");
        if (!content)
            return;
        const bounds = content.getBoundingClientRect();
        if (!bounds.width || !bounds.height)
            return;
        const cache = new Map<Element, Rect>();
        const read = (el: Element) => {
            let rect = cache.get(el);
            if (!rect) {
                rect = relativeRect(el.getBoundingClientRect(), bounds, latest.current.scale);
                cache.set(el, rect);
            }
            return rect;
        };
        const targets = new Map([...content.querySelectorAll<HTMLElement>("[data-submission-slot-id]")].map(el => [el.dataset.submissionSlotId, el]));
        const loose = new Map([...content.querySelectorAll<HTMLElement>("[data-submission-piece-id]")].map(el => [el.dataset.submissionPieceId, el]));
        const paths: Record<string, string[]> = {}, labels: Record<string, Point> = {};
        const placedCards = [...content.querySelectorAll<HTMLElement>(".argument-node")];
        const labelPoints: Point[] = [];
        for (const spec of latest.current.specs) {
            const target = targets.get(spec.id), action = target?.closest(".event-graph-cluster")?.querySelector(".action-node");
            if (!target || !action)
                continue;
            const source = read(action);
            const connected = loose.get(target.dataset.submissionConnectedPieceId);
            let targetRect: Rect;
            if (connected) {
                const linked = [...targets.values()].filter(el => el.dataset.submissionConnectedPieceId === connected.dataset.submissionPieceId);
                const anchor = connectionAnchorPoint(read(connected), Math.max(0, linked.indexOf(target)), linked.length);
                targetRect = { left: anchor.x - 4, top: anchor.y - 4, width: 8, height: 8 };
            }
            else
                targetRect = read(target.querySelector(".argument-piece") || target);
            const sc = rectCenter(source), tc = rectCenter(targetRect);
            const cards = [...target.querySelectorAll<HTMLElement>("[data-submission-placement-target]")];
            const piece = spec.placementTarget ? cards.find(card => card.dataset.submissionPlacementTarget === spec.placementTarget) : spec.targetPieceId ? cards.find(card => card.dataset.submissionPlacedPieceId === spec.targetPieceId) : undefined;
            if (spec.placementTarget && !piece)
                continue;
            const targetCard = connected || piece || target;
            const targetGeometry = piece ? read(piece) : targetRect;
            const obstacles = placedCards.filter(card => card !== action && card !== targetCard && !targetCard.contains(card)).map(read);
            const routed = routedSubmissionCurve(source, targetGeometry, spec.role, obstacles, labelPoints, spec.placementTarget ? cards.map(read) : []);
            const label = content.classList.contains("mp-all-submissions-puzzle-graph") ? { x: (sc.x + tc.x) / 2, y: (sc.y + tc.y) / 2 } : routed.label;
            labels[spec.id] = label;
            labelPoints.push(label);
            const curve = routed.curve;
            const count = spec.contributors?.length || 1;
            paths[spec.key] = Array.from({ length: count }, (_, index) => contributorPath(curve, index, count));
        }
        const next = { paths, labels };
        setGeometry(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
    };
    const measureRef = useRef(measure);
    measureRef.current = measure;
    useLayoutEffect(() => {
        const host = root.current;
        if (!host)
            return;
        let frame = 0;
        const schedule = () => {
            if (!frame)
                frame = requestAnimationFrame(() => { frame = 0; measureRef.current(); });
        };
        const observer = new ResizeObserver(schedule);
        observer.observe(host);
        host.querySelectorAll(".event-graph-cluster,.argument-node").forEach(el => observer.observe(el));
        host.addEventListener("load", schedule, true);
        host.addEventListener("scroll", schedule, true);
        schedule();
        return () => { cancelAnimationFrame(frame); observer.disconnect(); host.removeEventListener("load", schedule, true); host.removeEventListener("scroll", schedule, true); };
    }, [revision]);
    useLayoutEffect(() => { const frame = requestAnimationFrame(() => measureRef.current()); return () => cancelAnimationFrame(frame); }, [scale, revision]);
    return geometry;
}
