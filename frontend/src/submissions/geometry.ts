import { rectAnchor, rectCenter, edgeCurve, pointOnCubic, type Rect, type Point } from "../puzzle/geometry";
import type { Curve, Layout } from "./types";
export function submissionCurve(source: Rect, target: Rect, role: string, stack: Rect[] = []): Curve {
    const center = rectCenter(target), sourceCenter = rectCenter(source);
    let start = rectAnchor(source, center, 8), end = rectAnchor(target, sourceCenter, 8);
    let curve = edgeCurve(start, end, role);
    if ((role === "agent" || role === "time") && stack.length > 1) {
        const side = sourceCenter.x < center.x - 1 ? -1 : 1, vertical = sourceCenter.y < center.y ? 1 : -1;
        const nearest = vertical > 0 ? Math.min(...stack.map(r => r.top)) : Math.max(...stack.map(r => r.top + r.height));
        const exposed = Math.abs((vertical > 0 ? target.top : target.top + target.height) - nearest) < 1;
        if (exposed) {
            end = rectAnchor(target, sourceCenter, 0);
            curve = edgeCurve(start, end, role);
        }
        else {
            end = { x: side < 0 ? target.left : target.left + target.width, y: vertical > 0 ? target.top + Math.min(20, target.height / 4) : target.top + target.height - Math.min(20, target.height / 4) };
            start = { x: side < 0 ? source.left - 8 : source.left + source.width + 8, y: vertical > 0 ? source.top + source.height - 16 : source.top + 16 };
            const corridor = side < 0 ? Math.min(start.x, end.x) - 32 : Math.max(start.x, end.x) + 32;
            curve = { controlOne: { x: corridor, y: start.y + (end.y - start.y) * .4 }, controlTwo: { x: end.x + side * 32, y: end.y - vertical * 32 } };
        }
    }
    return { start, end, ...curve };
}
export function contributorPath(curve: Curve, index = 0, count = 1) {
    const { start, end, controlOne, controlTwo } = curve;
    const offset = (index - (count - 1) / 2) * 8, dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx, dy) || 1;
    return `M ${start.x} ${start.y} C ${controlOne.x - dy / length * offset} ${controlOne.y + dx / length * offset}, ${controlTwo.x - dy / length * offset} ${controlTwo.y + dx / length * offset}, ${end.x} ${end.y}`;
}
export function curveLabel(curve: Curve) { return pointOnCubic(curve.start, curve.controlOne, curve.controlTwo, curve.end, .5); }

function inside(point: Point, rect: Rect, padding = 0) {
    return point.x >= rect.left - padding && point.x <= rect.left + rect.width + padding
        && point.y >= rect.top - padding && point.y <= rect.top + rect.height + padding;
}
function curveCollisions(curve: Curve, obstacles: Rect[]) {
    let collisions = 0;
    // Ignore the very ends: anchors intentionally touch their own source/target.
    for (let step = 3; step < 77; step++) {
        const point = pointOnCubic(curve.start, curve.controlOne, curve.controlTwo, curve.end, step / 80);
        if (obstacles.some(rect => inside(point, rect, 20))) collisions++;
    }
    return collisions;
}
function labelBlocked(point: Point, obstacles: Rect[], labels: Point[]) {
    // The entire pill is reserved, not only its centre. This keeps long edge
    // text from clipping a card even when the centre happens to be clear.
    const labelRect: Rect = { left: point.x - 76, top: point.y - 20, width: 152, height: 40 };
    const overlaps = (left: Rect, right: Rect) => left.left < right.left + right.width && left.left + left.width > right.left && left.top < right.top + right.height && left.top + left.height > right.top;
    return obstacles.some(rect => overlaps(labelRect, { left: rect.left - 10, top: rect.top - 10, width: rect.width + 20, height: rect.height + 20 }))
        || labels.some(label => Math.abs(point.x - label.x) < 156 && Math.abs(point.y - label.y) < 44);
}
/**
 * Reference boards are laid out before their connectors are drawn. Try parallel
 * curve corridors until the connector and its label clear every placed card and
 * every earlier label. Interactive construction keeps its direct manipulation
 * geometry; this router is only used by read-only/reference presentations.
 */
export function routedSubmissionCurve(source: Rect, target: Rect, role: string, obstacles: Rect[], labels: Point[] = [], stack: Rect[] = []) {
    const base = submissionCurve(source, target, role, stack);
    const dx = base.end.x - base.start.x, dy = base.end.y - base.start.y;
    const length = Math.hypot(dx, dy) || 1;
    const normal = { x: -dy / length, y: dx / length };
    // A small fixed detour works for empty boards but fails as soon as a long
    // piece or a stacked reference card occupies the whole local corridor.
    // Scale the escape distance to the measured obstacles, then widen it until
    // a clear route is found.
    const escape = Math.max(72, ...obstacles.map(rect => Math.max(rect.width, rect.height) + 48));
    const offsets = [0, -escape, escape, -escape * 2, escape * 2, -escape * 3, escape * 3, -escape * 4, escape * 4];
    const candidates = offsets.map(offset => ({
        offset,
        curve: offset ? {
            ...base,
            controlOne: { x: base.controlOne.x + normal.x * offset, y: base.controlOne.y + normal.y * offset },
            controlTwo: { x: base.controlTwo.x + normal.x * offset, y: base.controlTwo.y + normal.y * offset },
        } : base,
    }));
    const selected = candidates.find(candidate => curveCollisions(candidate.curve, obstacles) === 0)
        || candidates.reduce((best, candidate) => curveCollisions(candidate.curve, obstacles) < curveCollisions(best.curve, obstacles) ? candidate : best);
    const midpoint = curveLabel(selected.curve);
    const label = [32, -32, 68, -68, 108, -108, 152, -152].map(offset => ({ x: midpoint.x + normal.x * offset, y: midpoint.y + normal.y * offset }))
        .find(point => !labelBlocked(point, obstacles, labels)) || midpoint;
    return { curve: selected.curve, label };
}

export function comparisonCurve(source: Point, target: Point, layout: Pick<Layout,"nodeWidth"|"nodeHeight">, laneIndex = 0, laneCount = 1) {
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const length = Math.hypot(dx, dy) || 1;
    const unitX = dx / length;
    const unitY = dy / length;
    const normalX = -unitY;
    const normalY = unitX;
    const laneOffset = (laneIndex - (laneCount - 1) / 2) * 24;
    const sourceGap = layout.nodeWidth / 2 + 10;
    const targetGap = layout.nodeWidth / 2 + 12;
    const start = {
      x: source.x + unitX * sourceGap + normalX * laneOffset,
      y: source.y + unitY * (layout.nodeHeight / 2 + 8) + normalY * laneOffset,
    };
    const end = {
      x: target.x - unitX * targetGap + normalX * laneOffset,
      y: target.y - unitY * (layout.nodeHeight / 2 + 9) + normalY * laneOffset,
    };
    const curveOffset = Math.min(70, Math.max(18, Math.abs(dx) * 0.12 + Math.abs(dy) * 0.04)) + Math.abs(laneOffset) * 0.35;
    const controlOne = {
      x: start.x + dx * 0.34 + normalX * curveOffset,
      y: start.y + dy * 0.08 + normalY * curveOffset,
    };
    const controlTwo = {
      x: end.x - dx * 0.34 + normalX * curveOffset,
      y: end.y - dy * 0.08 + normalY * curveOffset,
    };
    return {
      path: `M ${start.x} ${start.y} C ${controlOne.x} ${controlOne.y}, ${controlTwo.x} ${controlTwo.y}, ${end.x} ${end.y}`,
      curve: { start, end, controlOne, controlTwo },
      label: {
        x: (start.x + end.x) / 2 + normalX * (curveOffset + 8),
        y: (start.y + end.y) / 2 + normalY * (curveOffset + 8),
      },
    };
  }

export function routedComparisonCurve(source: Point, target: Point, layout: Pick<Layout,"nodeWidth"|"nodeHeight">, laneIndex: number, laneCount: number, obstacles: Rect[], labels: Point[] = []) {
    const base = comparisonCurve(source, target, layout, laneIndex, laneCount);
    const dx = base.curve.end.x - base.curve.start.x, dy = base.curve.end.y - base.curve.start.y;
    const length = Math.hypot(dx, dy) || 1;
    const normal = { x: -dy / length, y: dx / length };
    const escape = Math.max(72, ...obstacles.map(rect => Math.max(rect.width, rect.height) + 48));
    const offsets = [0, -escape, escape, -escape * 2, escape * 2, -escape * 3, escape * 3, -escape * 4, escape * 4];
    const candidates = offsets.map(offset => ({
        curve: offset ? {
            ...base.curve,
            controlOne: { x: base.curve.controlOne.x + normal.x * offset, y: base.curve.controlOne.y + normal.y * offset },
            controlTwo: { x: base.curve.controlTwo.x + normal.x * offset, y: base.curve.controlTwo.y + normal.y * offset },
        } : base.curve,
    }));
    const selected = candidates.find(candidate => curveCollisions(candidate.curve, obstacles) === 0)
        || candidates.reduce((best, candidate) => curveCollisions(candidate.curve, obstacles) < curveCollisions(best.curve, obstacles) ? candidate : best);
    const midpoint = curveLabel(selected.curve);
    const label = [32, -32, 68, -68, 108, -108, 152, -152].map(offset => ({ x: midpoint.x + normal.x * offset, y: midpoint.y + normal.y * offset }))
        .find(point => !labelBlocked(point, obstacles, labels)) || midpoint;
    return { path: `M ${selected.curve.start.x} ${selected.curve.start.y} C ${selected.curve.controlOne.x} ${selected.curve.controlOne.y}, ${selected.curve.controlTwo.x} ${selected.curve.controlTwo.y}, ${selected.curve.end.x} ${selected.curve.end.y}`, curve: selected.curve, label };
}

function segmentHitsRect(from: Point, to: Point, rect: Rect, padding = 14) {
    const left = rect.left - padding, right = rect.left + rect.width + padding;
    const top = rect.top - padding, bottom = rect.top + rect.height + padding;
    if (Math.abs(from.x - to.x) < .1) {
        const low = Math.min(from.y, to.y), high = Math.max(from.y, to.y);
        return from.x >= left && from.x <= right && high >= top && low <= bottom;
    }
    const low = Math.min(from.x, to.x), high = Math.max(from.x, to.x);
    return from.y >= top && from.y <= bottom && high >= left && low <= right;
}
function segmentsBlocked(points: Point[], obstacles: Rect[]) {
    return points.slice(1).reduce((total, point, index) => total + obstacles.filter(rect => segmentHitsRect(points[index], point, rect)).length, 0);
}
function routeLength(points: Point[]) {
    return points.slice(1).reduce((total, point, index) => total + Math.abs(point.x - points[index].x) + Math.abs(point.y - points[index].y), 0);
}
function routeLabelBase(points: Point[]) {
    // Prefer an interior leg. The first and last legs meet cards and should not
    // be used as text territory.
    const candidates = points.slice(1).map((point, index) => ({
        from: points[index], to: point,
        interior: index > 0 && index < points.length - 2,
    }));
    const legs = candidates.some(leg => leg.interior) ? candidates.filter(leg => leg.interior) : candidates;
    const leg = legs.reduce((longest, current) => routeLength([current.from, current.to]) > routeLength([longest.from, longest.to]) ? current : longest);
    return { x: (leg.from.x + leg.to.x) / 2, y: (leg.from.y + leg.to.y) / 2 };
}
/** A compact Manhattan route for the scoring/discussion board. */
export function orthogonalReferenceRoute(source: Rect, target: Rect, obstacles: Rect[], labels: Point[] = [], lane = 0) {
    const sourceCenter = rectCenter(source), targetCenter = rectCenter(target);
    const sign = (value: number, fallback = 1) => value < 0 ? -1 : value > 0 ? 1 : fallback;
    // Every route enters and leaves through the side used by its first/last
    // segment.  Anchoring only from centre-to-centre makes an orthogonal route
    // finish on the wrong side of a card, which makes the arrowhead look as if
    // it is pointing away from its destination.
    const sideAnchor = (rect: Rect, axis: "x" | "y", direction: number): Point => axis === "x"
        ? { x: rect.left + rect.width / 2 + sign(direction) * (rect.width / 2 + 4), y: rect.top + rect.height / 2 }
        : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 + sign(direction) * (rect.height / 2 + 4) };
    const clearance = 32;
    const xLanes = [...new Set([(sourceCenter.x + targetCenter.x) / 2, ...obstacles.flatMap(rect => [rect.left - clearance, rect.left + rect.width + clearance])])];
    const yLanes = [...new Set([(sourceCenter.y + targetCenter.y) / 2, ...obstacles.flatMap(rect => [rect.top - clearance, rect.top + rect.height + clearance])])];
    const sourceToTargetX = sign(targetCenter.x - sourceCenter.x);
    const sourceToTargetY = sign(targetCenter.y - sourceCenter.y);
    const targetFromSourceX = sign(sourceCenter.x - targetCenter.x);
    const targetFromSourceY = sign(sourceCenter.y - targetCenter.y);
    const horizontalStart = sideAnchor(source, "x", sourceToTargetX);
    const horizontalEnd = sideAnchor(target, "y", targetFromSourceY);
    const verticalStart = sideAnchor(source, "y", sourceToTargetY);
    const verticalEnd = sideAnchor(target, "x", targetFromSourceX);
    const candidates: Point[][] = [
        // Both direct elbow choices are valid when no other card occupies them.
        [horizontalStart, { x: horizontalEnd.x, y: horizontalStart.y }, horizontalEnd],
        [verticalStart, { x: verticalStart.x, y: verticalEnd.y }, verticalEnd],
        // Otherwise take a clean, full 90-degree detour through an open row or
        // column beside the already placed cards.
        ...yLanes.map(y => {
            const start = sideAnchor(source, "y", y - sourceCenter.y);
            const end = sideAnchor(target, "y", y - targetCenter.y);
            return [start, { x: start.x, y }, { x: end.x, y }, end];
        }),
        ...xLanes.map(x => {
            const start = sideAnchor(source, "x", x - sourceCenter.x);
            const end = sideAnchor(target, "x", x - targetCenter.x);
            return [start, { x, y: start.y }, { x, y: end.y }, end];
        }),
    ];
    const points = candidates.reduce((best, candidate, index) => {
        const bestIndex = candidates.indexOf(best);
        const blocked = segmentsBlocked(candidate, obstacles), bestBlocked = segmentsBlocked(best, obstacles);
        // Parallel/bidirectional edges deliberately choose alternate clear elbows.
        // The penalty is tiny compared with an obstacle collision, but breaks the
        // old identical-route tie deterministically.
        const lanePenalty = lane ? Math.abs((index % Math.max(2, candidates.length)) - (lane % Math.max(2, candidates.length))) * 10000 : 0;
        const bestPenalty = lane ? Math.abs((bestIndex % Math.max(2, candidates.length)) - (lane % Math.max(2, candidates.length))) * 10000 : 0;
        return blocked < bestBlocked || (blocked === bestBlocked && routeLength(candidate) + lanePenalty < routeLength(best) + bestPenalty) ? candidate : best;
    });
    const labelBase = routeLabelBase(points);
    const middleIsVertical = points.length > 3
        ? Math.abs(points[2].y - points[1].y) > Math.abs(points[2].x - points[1].x)
        : Math.abs(points.at(-1)!.y - points[0].y) > Math.abs(points.at(-1)!.x - points[0].x);
    const labelCandidates = middleIsVertical
        ? [28, -28, 56, -56, 92, -92].map(offset => ({ x: labelBase.x + offset, y: labelBase.y }))
        : [28, -28, 56, -56, 92, -92].map(offset => ({ x: labelBase.x, y: labelBase.y + offset }));
    const label = labelCandidates.find(point => !labelBlocked(point, obstacles, labels)) || labelBase;
    return { d: `M ${points[0].x} ${points[0].y} ${points.slice(1).map(point => `L ${point.x} ${point.y}`).join(" ")}`, label };
}
