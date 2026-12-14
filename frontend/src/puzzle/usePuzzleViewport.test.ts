import { describe, expect, it } from "vitest";
import { bestSolutionColumns, referenceGridColumns, solutionGrid } from "./usePuzzleViewport";

const cluster = { width: 920, height: 539 };
describe("solution board layout", () => {
  it("uses a near-square reference grid and grows beyond the viewport as rows are added", () => {
    const best = bestSolutionColumns(7, cluster, { width: 1240, height: 790 });
    expect(best.columns).toBe(3);
    expect(best.fit).toBeGreaterThan(0);
    expect(solutionGrid(7, best.columns, cluster).height).toBeGreaterThan(790);
  });
  it("uses the same compact shape regardless of the viewport width", () => {
    expect(bestSolutionColumns(7, cluster, { width: 820, height: 900 }).columns).toBe(3);
    expect(bestSolutionColumns(7, cluster, { width: 2000, height: 900 }).columns).toBe(3);
    expect(bestSolutionColumns(1, cluster, { width: 1240, height: 790 }).columns).toBe(1);
  });
  it("calculates rows and columns from any piece count", () => {
    expect(referenceGridColumns(9)).toBe(3);
    expect(referenceGridColumns(10)).toBe(4);
    expect(referenceGridColumns(16)).toBe(4);
  });
  it("enlarges a compact solution to use the available canvas", () => {
    expect(bestSolutionColumns(1, cluster, { width: 1240, height: 790 }).fit).toBeGreaterThan(1);
  });
});
