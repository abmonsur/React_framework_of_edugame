import { describe, expect, it } from "vitest";
import { collaborativeLayout } from "./geometry";

const node = (id: string, label = id) => ({ id, label, type: "concept" }) as any;
const overlaps = (a: { left:number; top:number; width:number; height:number }, b: { left:number; top:number; width:number; height:number }) => a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;

describe("generated graph layout", () => {
  it("keeps measured long-label cards separate across branches and disconnected components", () => {
    const nodes = [node("a", "A deliberately long label that wraps onto several lines"), node("b"), node("c"), node("d"), node("e")];
    const measured = new Map([["a", { width: 286, height: 138 }], ["b", { width: 180, height: 74 }], ["c", { width: 210, height: 96 }], ["d", { width: 150, height: 74 }], ["e", { width: 150, height: 74 }]]);
    const layout = collaborativeLayout(nodes, 420, [{ source: "a", target: "b" }, { source: "a", target: "c" }, { source: "d", target: "e" }], measured);
    const rects = [...layout.rects.values()];
    expect(rects.every((rect, index) => rects.slice(index + 1).every(other => !overlaps(rect, other)))).toBe(true);
    expect(layout.width).toBeGreaterThanOrEqual(420);
  });

  it("is deterministic and terminates for cycles and parallel connections", () => {
    const nodes = [node("a"), node("b"), node("c")];
    const edges = [{ source: "a", target: "b" }, { source: "b", target: "a" }, { source: "b", target: "c" }, { source: "b", target: "c" }];
    const first = collaborativeLayout(nodes, 760, edges);
    const second = collaborativeLayout([...nodes].reverse(), 760, [...edges].reverse());
    expect([...first.positions]).toEqual([...second.positions]);
    expect(first.height).toBeGreaterThan(0);
  });
});
