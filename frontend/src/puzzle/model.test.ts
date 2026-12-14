import { describe, expect, it } from "vitest";
import { buildProposal, describePuzzle, moveEvent, normalizeSnapshot, parkPiece, place, relabelConnection, removePiece, usePieceAsRelation } from "./model";
import type { Snapshot } from "./types";

const model = describePuzzle({ events: [
  { id: "e1", order: 0, trigger: "runs", scene_index: 0, agent: ["Ana"], location: "park" },
  { id: "e2", order: 1, trigger: "eats", scene_index: 1, agent: ["Ana"], location: "cafe" },
] });
const slotsOf = (eventId: string) => model.arguments.filter(arg => arg.eventId === eventId).map(arg => arg.id);
const [a1, a2] = slotsOf("e1"); const [b1] = slotsOf("e2");
const piece = model.pieces[0].id;
const board = (): Snapshot => ({ version: 2, placedEvents: [{ eventId: "e1", left: "", top: "" }, { eventId: "e2", left: "", top: "" }], slots: [], loosePieces: [] });

describe("single-use node pieces", () => {
  it("moves a parked node from its previous arrow to the new one", () => {
    let snapshot = parkPiece(model, board(), piece, "40px", "50px");
    snapshot = place(model, snapshot, a1, piece, true);
    snapshot = place(model, snapshot, b1, piece, true);
    expect(snapshot.slots.map(slot => [slot.slotId, slot.mode])).toEqual([[b1, "connected"]]);
    expect(snapshot.loosePieces).toEqual([{ pieceId: piece, left: "40px", top: "50px" }]);
  });
  it("keeps the node's board position when it is moved to another arrow", () => {
    let snapshot = place(model, parkPiece(model, board(), piece, "0px", "0px"), a1, piece, true);
    snapshot = parkPiece(model, snapshot, piece, "300px", "120px");
    expect(snapshot.loosePieces[0]).toMatchObject({ left: "300px", top: "120px" });
    snapshot = place(model, snapshot, a2, piece);
    expect(snapshot.slots.map(slot => [slot.slotId, slot.mode])).toEqual([[a2, "connected"]]);
    expect(snapshot.loosePieces[0]).toMatchObject({ left: "300px", top: "120px" });
  });
  it("turns an embedded piece into a floating one without losing its link", () => {
    const snapshot = parkPiece(model, place(model, board(), a1, piece), piece, "10px", "10px");
    expect(snapshot.slots).toMatchObject([{ slotId: a1, pieceId: piece, mode: "connected" }]);
  });
  it("removes a piece and its arrows when it leaves the board", () => {
    const connected = place(model, parkPiece(model, board(), piece, "0px", "0px"), a1, piece, true);
    expect(removePiece(connected, piece, null)).toMatchObject({ slots: [], loosePieces: [] });
    const embedded = place(model, place(model, board(), a1, piece), b1, piece, true);
    expect(removePiece(embedded, piece, a1).slots).toEqual([]);
  });
  it("repairs blank legacy coordinates and keeps restored pieces clear of events", () => {
    const restored = normalizeSnapshot(model, { ...board(), loosePieces: [{ pieceId: piece, left: "", top: "" }] });
    const loose = restored.loosePieces[0];
    expect(loose.left).toMatch(/^\d+px$/);
    expect(loose.top).toMatch(/^\d+px$/);
    const x = Number.parseFloat(loose.left), y = Number.parseFloat(loose.top);
    for (const event of restored.placedEvents) {
      const eventX = Number.parseFloat(event.left), eventY = Number.parseFloat(event.top);
      expect(x + 210 + 32 <= eventX || eventX + 390 + 32 <= x || y + 96 + 32 <= eventY || eventY + 190 + 32 <= y).toBe(true);
    }
  });
});

describe("movable event pieces", () => {
  it("saves a new canvas position without changing its connections", () => {
    const connected = place(model, board(), a1, piece, true);
    const moved = moveEvent(connected, "e1", "420px", "260px");
    expect(moved.placedEvents[0]).toMatchObject({ eventId: "e1", left: "420px", top: "260px" });
    expect(moved.slots).toEqual(connected.slots);
  });
});

describe("draggable relation labels", () => {
  it("moves an existing arrow to another available label on the same event", () => {
    const connected = place(model, board(), a1, piece, true);
    const relabeled = relabelConnection(model, connected, a1, a2);
    expect(relabeled.slots).toMatchObject([{ slotId: a2, pieceId: piece, mode: "connected" }]);
  });
  it("does not overwrite an occupied label or move a label between events", () => {
    const secondPiece = model.pieces.find(item => item.id !== piece)!.id;
    const connected = place(model, place(model, board(), a1, piece, true), a2, secondPiece, true);
    expect(relabelConnection(model, connected, a1, a2)).toEqual(connected);
    expect(relabelConnection(model, connected, a1, b1)).toEqual(connected);
  });
});

describe("reusable edge pieces", () => {
  it("uses an edge label on an arrow and submits its text", () => {
    const relationPiece = model.edgePieces[0]!;
    const connected = place(model, board(), a1, piece, true, { x: .2, y: .8 });
    const labeled = usePieceAsRelation(model, connected, a1, relationPiece.id);
    expect(labeled.slots[0]).toMatchObject({ relationPieceId: relationPiece.id, anchorX: .2, anchorY: .8 });
    expect(buildProposal(model, labeled).boardEdges[0]).toMatchObject({ edge: { label: relationPiece.value } });
  });
  it("lets the same edge label be used on multiple arrows", () => {
    const first = place(model, board(), a1, piece, true);
    const secondPiece = model.pieces.find(item => item.id !== piece)!;
    const second = place(model, first, a2, secondPiece.id, true);
    const labeled = usePieceAsRelation(model, second, a1, model.edgePieces[0]!.id);
    const reused = usePieceAsRelation(model, labeled, a2, model.edgePieces[0]!.id);
    expect(reused.slots.map(slot => slot.relationPieceId)).toEqual([model.edgePieces[0]!.id, model.edgePieces[0]!.id]);
  });
  it("preserves and clamps a player-chosen arrow attachment point", () => {
    const connected = place(model, board(), a1, piece, true, { x: 1.4, y: -.2 });
    const restored = normalizeSnapshot(model, connected);
    expect(restored.slots[0]).toMatchObject({ anchorX: 1, anchorY: 0 });
  });
});

describe("single-use semantic pieces", () => {
  const semantic = describePuzzle({ argumentModelVersion: 2, semanticArguments: [{ id: "ana", value: "Ana", normalizedValue: "ana", occurrences: [] }], events: [
    { id: "e1", order: 0, trigger: "runs", scene_index: 0, agent: ["Ana"] },
    { id: "e2", order: 1, trigger: "eats", scene_index: 1, agent: ["Ana"] },
  ] });
  const [s1] = semantic.arguments.filter(arg => arg.eventId === "e1").map(arg => arg.id);
  const [s2] = semantic.arguments.filter(arg => arg.eventId === "e2").map(arg => arg.id);

  it("moves one free card to a new relation handle", () => {
    const moved = place(semantic, place(semantic, board(), s1, "ana"), s2, "ana");
    expect(moved.slots.map(slot => [slot.slotId, slot.mode])).toEqual([[s2, "connected"]]);
    expect(moved.loosePieces).toHaveLength(1);
  });
  it("replaces the previous arrow when connected again", () => {
    const linked = place(semantic, place(semantic, board(), s1, "ana"), s2, "ana", true);
    expect(linked.slots.map(slot => [slot.slotId, slot.mode])).toEqual([[s2, "connected"]]);
  });
  it("collapses saved drafts that embedded the same card twice", () => {
    const restored = normalizeSnapshot(semantic, { ...board(), slots: [{ slotId: s1, pieceId: "ana", mode: "placed" }, { slotId: s2, pieceId: "ana", mode: "placed" }] });
    expect(restored.slots.map(slot => slot.mode)).toEqual(["connected", "connected"]);
    expect(restored.loosePieces).toHaveLength(1);
  });
});
