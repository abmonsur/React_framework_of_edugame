import { describe, expect, it } from "vitest";
import evidence = require("./connection-evidence.js");

const game = (required: string[]) => ({ id: "game-1", puzzleData: { argumentModelVersion: 2, story: "A gardener plants seeds.", evidenceRequiredPieceIds: required } });
const progress = { version: 3, placedEvents: [], loosePieces: [], slots: [
  { slotId: "event:agent", pieceId: "gardener" },
  { slotId: "event:patient", pieceId: "seeds" },
] };
const fail = (_status: number, message: string): never => { throw new Error(message); };

describe("selective connection evidence", () => {
  it("requires evidence only for connections using teacher-selected pieces", () => {
    const configured = game(["gardener"]);
    const source = evidence.storySource(configured);
    const passage = { sourceId: source.id, sourceRevision: source.revision, start: 0, end: 10, text: "A gardener" };
    const withSelectedEvidence = { ...progress, evidence: { version: 1, connections: { '["event:agent","gardener"]': [passage] } } };
    expect(() => evidence.validateEvidence(configured, withSelectedEvidence, fail, true)).not.toThrow();
    expect(() => evidence.validateEvidence(configured, progress, fail, true)).toThrow(/selected by your teacher/);
  });

  it("allows submission without evidence when no pieces are selected", () => {
    expect(() => evidence.validateEvidence(game([]), progress, fail, true)).not.toThrow();
  });
});
