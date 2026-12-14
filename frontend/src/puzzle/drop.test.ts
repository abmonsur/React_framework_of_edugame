import { describe, expect, it } from "vitest";
import { dragKey, dropEvent, hasPieceSpacing, MIN_PIECE_GAP, spacedPiecePosition } from "./drop";
import type { Gesture } from "./usePuzzlePointer";
import type { Snapshot } from "./types";

const card = { width: 190, height: 96 };
const occupied = [{ left: 100, top: 100, width: 190, height: 96 }];

describe("free puzzle-piece spacing", () => {
  it("keeps a valid requested position unchanged", () => {
    expect(spacedPiecePosition({ x: 400, y: 100 }, card, occupied, { width: 1000, height: 800 })).toEqual({ x: 400, y: 100 });
  });

  it("moves an overlapping drop to the nearest position with room for an arrow label", () => {
    const placed = spacedPiecePosition({ x: 120, y: 110 }, card, occupied, { width: 1000, height: 800 });
    expect(placed).not.toEqual({ x: 120, y: 110 });
    expect(hasPieceSpacing(placed, card, occupied)).toBe(true);
  });

  it("requires the configured minimum corridor between cards", () => {
    expect(hasPieceSpacing({ x: 100 + card.width + MIN_PIECE_GAP - 1, y: 100 }, card, occupied)).toBe(false);
    expect(hasPieceSpacing({ x: 100 + card.width + MIN_PIECE_GAP, y: 100 }, card, occupied)).toBe(true);
  });

  it("invalidates arrow geometry throughout both piece and event drags", () => {
    const gesture = (kind: Gesture["kind"]): Gesture => ({ pointerId: 1, kind, id: "node", startX: 0, startY: 0, x: 25, y: 30, moved: true, over: "", originX: 0, originY: 0, fromBoard: true, fromSlot: null });
    expect(dragKey(gesture("piece"))).toBe("piece:25,30");
    expect(dragKey(gesture("event"))).toBe("event:25,30");
    expect(dragKey(gesture("connector"))).toBe("");
  });

  it("adds a tray event at the board position where it is dropped", () => {
    const board = document.createElement("div");
    board.getBoundingClientRect = () => ({ left: 100, top: 80, right: 1300, bottom: 1080, width: 1200, height: 1000, x: 100, y: 80, toJSON: () => ({}) });
    Object.defineProperties(board, { offsetWidth: { value: 1200 }, offsetHeight: { value: 1000 } });
    const snapshot: Snapshot = { version: 2, placedEvents: [], slots: [], loosePieces: [] };
    const dropped = dropEvent(snapshot, { kind: "event", id: "event-1", startX: 40, startY: 50, x: 500, y: 350, over: "", originX: 20, originY: 30, fromBoard: false }, board, 1);
    expect(dropped.placedEvents).toEqual([{ eventId: "event-1", left: "380px", top: "250px" }]);
  });
});
