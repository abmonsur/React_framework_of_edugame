import { describe, expect, it } from "vitest";
import { mosaicPieces } from "./mosaicPuzzle";
import { PHASES } from "./workspace-model";

describe("phase mosaic pieces", () => {
  it("cuts one piece per phase, with the centre piece arriving last", () => {
    const pieces = mosaicPieces(PHASES.length);
    expect(pieces).toHaveLength(PHASES.length);
    expect(pieces.map(piece => piece.middle)).toEqual([...Array(PHASES.length - 1).fill(false), true]);
    for (const piece of pieces) expect(piece.path).toMatch(/^M[\d.]+ [\d.]+.*Z$/);
  });
  it("keeps every piece path free of invalid numbers for other phase counts", () => {
    for (const count of [1, 2, 3, 4, 8]) {
      const pieces = mosaicPieces(count);
      expect(pieces).toHaveLength(count);
      for (const piece of pieces) expect(piece.path).not.toMatch(/NaN|Infinity/);
    }
  });
});
