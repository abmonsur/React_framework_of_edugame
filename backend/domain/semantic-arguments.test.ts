import { describe, expect, it } from "vitest";
import semanticArguments = require("./semantic-arguments.js");

const pieces = [
  { id: "alice", value: "Alice", occurrences: [] },
  { id: "because", value: "because", occurrences: [] },
];
const game = {
  puzzleData: {
    argumentModelVersion: 2,
    semanticArguments: pieces,
    events: [{ id: "event-1", order: 0, trigger: "runs", scene_index: 0 }],
  },
};

describe("custom arrow relationships", () => {
  it("validates and submits a puzzle piece used as the relationship", () => {
    const progress = { version: 3, placedEvents: [{ eventId: "event-1", left: "0px", top: "0px" }], loosePieces: [{ pieceId: "alice", left: "20px", top: "20px" }], slots: [{ slotId: "event-1:agent", pieceId: "alice", relationPieceId: "because", anchorX: .8, anchorY: .25 }] };
    semanticArguments.validateProgress(game, progress, (_status: number, message: string) => { throw new Error(message); });
    expect(semanticArguments.submissionMetadata(game, progress).boardEdges[0].edge.label).toBe("because");
  });
});
