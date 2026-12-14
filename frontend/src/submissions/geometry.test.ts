import { describe, expect, it } from "vitest";
import { pointOnCubic, type Rect } from "../puzzle/geometry";
import { orthogonalReferenceRoute, routedSubmissionCurve } from "./geometry";

const source: Rect = { left: 0, top: 40, width: 100, height: 80 };
const target: Rect = { left: 440, top: 40, width: 100, height: 80 };
const blocker: Rect = { left: 210, top: 20, width: 120, height: 120 };

function intersects(point: { x: number; y: number }, rect: Rect, padding = 12) {
  return point.x >= rect.left - padding && point.x <= rect.left + rect.width + padding
    && point.y >= rect.top - padding && point.y <= rect.top + rect.height + padding;
}

describe("routedSubmissionCurve", () => {
  it("chooses a clear corridor around an already placed piece", () => {
    const { curve } = routedSubmissionCurve(source, target, "location", [blocker]);
    for (let step = 2; step < 18; step++) {
      expect(intersects(pointOnCubic(curve.start, curve.controlOne, curve.controlTwo, curve.end, step / 20), blocker)).toBe(false);
    }
  });

  it("keeps a new edge label away from a placed piece and an earlier label", () => {
    const earlierLabel = { x: 270, y: 210 };
    const { label } = routedSubmissionCurve(source, target, "location", [blocker], [earlierLabel]);
    expect(intersects(label, blocker, 18)).toBe(false);
    expect(Math.abs(label.x - earlierLabel.x) < 128 && Math.abs(label.y - earlierLabel.y) < 34).toBe(false);
  });
});

describe("orthogonalReferenceRoute", () => {
  it("uses only 90-degree segments and detours around an already placed piece", () => {
    const route = orthogonalReferenceRoute(source, target, [blocker]);
    expect(route.d).toMatch(/^M [\d.-]+ [\d.-]+(?: L [\d.-]+ [\d.-]+)+$/);
    expect(route.d).not.toContain("C ");

    const values = [...route.d.matchAll(/[\d.-]+/g)].map(match => Number(match[0]));
    const points = values.reduce<{ x: number; y: number }[]>((all, value, index) => {
      if (index % 2 === 0) all.push({ x: value, y: values[index + 1] });
      return all;
    }, []);
    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1], to = points[index];
      expect(from.x === to.x || from.y === to.y).toBe(true);
      // The complete segment must stay outside the blocker plus arrow clearance.
      if (from.x === to.x) expect(from.x >= blocker.left + blocker.width + 14 || from.x <= blocker.left - 14).toBe(true);
      if (from.y === to.y) expect(from.y >= blocker.top + blocker.height + 14 || from.y <= blocker.top - 14).toBe(true);
    }
    const end = points.at(-1)!;
    const beforeEnd = points.at(-2)!;
    // The final segment enters the target from the same side where the arrow
    // finishes; it cannot arrive sideways at an unrelated card edge.
    const arrivesAtTarget = (end.y === target.top - 4 && beforeEnd.y < end.y)
      || (end.y === target.top + target.height + 4 && beforeEnd.y > end.y)
      || (end.x === target.left - 4 && beforeEnd.x < end.x)
      || (end.x === target.left + target.width + 4 && beforeEnd.x > end.x);
    expect(arrivesAtTarget).toBe(true);
  });
});
