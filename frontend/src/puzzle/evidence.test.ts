import { describe, expect, it } from "vitest";
import { evidenceReadiness, setConnectionEvidence } from "./evidence";
import type { StoryEvidenceSource } from "@mosaic/shared";
import type { PuzzleProgress } from "../types/contracts";

const source: StoryEvidenceSource = { id: "story:1", revision: "rev", offsetUnit: "utf-16", text: "A gardener plants seeds.", available: true };
const progress: PuzzleProgress = { version: 3, placedEvents: [], loosePieces: [], slots: [
  { slotId: "event:agent", pieceId: "gardener" },
  { slotId: "event:patient", pieceId: "seeds" },
] };

describe("selective evidence readiness", () => {
  it("counts only connections that use required pieces", () => {
    const missing = evidenceReadiness(progress, source, ["gardener"]);
    expect(missing).toEqual({ missing: ['["event:agent","gardener"]'], covered: 0, required: 1, ready: false });
    const supported = setConnectionEvidence(progress, "event:agent", "gardener", [{ start: 0, end: 10 }], source);
    expect(evidenceReadiness(supported, source, ["gardener"])).toEqual({ missing: [], covered: 1, required: 1, ready: true });
  });

  it("is ready when none of the current connections require evidence", () => {
    expect(evidenceReadiness(progress, source, [])).toEqual({ missing: [], covered: 0, required: 0, ready: true });
  });
});
