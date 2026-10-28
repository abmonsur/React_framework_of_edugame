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
