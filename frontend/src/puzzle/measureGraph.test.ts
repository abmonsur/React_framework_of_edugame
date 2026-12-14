import { describe, expect, it } from "vitest";
import { measureGraph } from "./measureGraph";

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

describe("free graph geometry", () => {
  it("draws every handle, including Agent, toward the argument piece", () => {
    const layout = document.createElement("div");
    layout.className = "puzzle-layout";
    const board = document.createElement("div");
    board.dataset.puzzleBoard = "true";
    board.getBoundingClientRect = () => rect(0, 0, 800, 600);
    const handle = document.createElement("button");
    handle.className = "graph-event-handle";
    handle.dataset.edgeId = "event-1:agent";
    handle.dataset.edgeRole = "agent";
    handle.dataset.connectedPieceId = "ana";
    handle.getBoundingClientRect = () => rect(100, 100, 20, 20);
    const piece = document.createElement("button");
    piece.className = "argument-piece board-piece";
    piece.dataset.argumentId = "ana";
    piece.getBoundingClientRect = () => rect(300, 90, 100, 60);
    board.append(handle, piece);
    layout.append(board);
    document.body.append(layout);
    try {
      const geometry = measureGraph(board, 1, null)!;
      expect(geometry.edges).toHaveLength(1);
      const numbers = geometry.edges[0].d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      expect(numbers[0]).toBeLessThan(numbers.at(-2)!);
      expect(geometry.edges[0].end.x).toBeGreaterThan(250);
    } finally {
      layout.remove();
    }
  });

  it("ends an arrow at the exact normalized point chosen on a puzzle piece", () => {
    const layout = document.createElement("div"); layout.className = "puzzle-layout";
    const board = document.createElement("div"); board.dataset.puzzleBoard = "true"; board.getBoundingClientRect = () => rect(0,0,800,600);
    const anchor = document.createElement("span"); anchor.className = "graph-event-edge-anchor"; anchor.dataset.edgeId = "event-1:agent"; anchor.dataset.edgeRole = "agent"; anchor.dataset.connectedPieceId = "ana"; anchor.dataset.targetAnchorX = ".25"; anchor.dataset.targetAnchorY = "1"; anchor.getBoundingClientRect = () => rect(100,100,2,2);
    const piece = document.createElement("button"); piece.className = "argument-piece board-piece"; piece.dataset.argumentId = "ana"; piece.getBoundingClientRect = () => rect(300,90,100,60);
    board.append(anchor,piece); layout.append(board); document.body.append(layout);
    try {
      const edge = measureGraph(board,1,null)!.edges[0];
      expect(edge.end.x).toBeGreaterThan(310);
      expect(edge.end.y).toBeGreaterThan(140);
    } finally { layout.remove(); }
  });
});
