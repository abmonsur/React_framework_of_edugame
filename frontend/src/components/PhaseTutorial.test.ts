// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { PHASE_GUIDES, dragDestination, dragStart, findTarget, handAngle, horizontalDragDistance } from "./PhaseTutorial";
import { PHASES } from "./workspace-model";

describe("phase walkthrough content", () => {
  it("provides a three-step guide for both roles in every phase", () => {
    expect(Object.keys(PHASE_GUIDES)).toEqual(PHASES);
    for (const phase of PHASES) {
      expect(PHASE_GUIDES[phase].teacher).toHaveLength(3);
      expect(PHASE_GUIDES[phase].student).toHaveLength(3);
    }
  });

  it("anchors every step to valid selectors in the real interface", () => {
    for (const phase of PHASES) for (const steps of Object.values(PHASE_GUIDES[phase])) for (const step of steps) {
      expect(step.selectors.length).toBeGreaterThan(0);
      if (step.motion === "drag") expect(step.dragTo?.length).toBeGreaterThan(0);
      for (const selector of [...step.selectors, ...(step.dragTo || [])]) expect(() => document.querySelector(selector)).not.toThrow();
    }
  });

  it("drags the right-side node piece toward the visible board viewport", () => {
    const [step,event] = PHASE_GUIDES.initial_proposals.student;
    expect(event.selectors[0]).toBe("#reactPuzzleEventColumn .puzzle-event-card");
    expect(step.selectors[0]).toBe("#reactPuzzleNodeColumn .argument-piece");
    expect(step.dragTo?.[0]).toBe("#reactPuzzleBoardViewport");
    expect(step.dropAnchor).toBe("right");
    const nodePieceCenter = 1_100;
    const destination = dragDestination({ left: 260, top: 100, width: 700, height: 500 }, step.dropAnchor);
    expect(destination.x).toBeLessThan(nodePieceCenter);
    expect(horizontalDragDistance(nodePieceCenter, destination.x, step.dropAnchor)).toBeLessThan(0);
    expect(horizontalDragDistance(500, 900, step.dropAnchor)).toBe(-64);
  });

  it("starts from the card edge facing the board and turns the hand toward its destination", () => {
    const source = { left: 1_000, top: 180, width: 180, height: 90 };
    const destination = { x: 860, y: 250 };
    const start = dragStart(source, destination);
    expect(start.x).toBeLessThan(1_090);
    expect(start.y).toBe(225);
    expect(handAngle(start, destination)).toBeGreaterThan(90);
  });
});

describe("findTarget", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  const sized = (element: HTMLElement) => { element.getBoundingClientRect = () => ({ top: 10, left: 20, width: 100, height: 30, right: 120, bottom: 40, x: 20, y: 10, toJSON() {} }); return element; };

  it("skips hidden and unmatched selectors and returns the first visible fallback", () => {
    document.body.innerHTML = `<div hidden><button id="a"></button></div><button id="b"></button>`;
    sized(document.getElementById("a")!); sized(document.getElementById("b")!);
    expect(findTarget(["#missing", "#a", "#b"])?.element.id).toBe("b");
  });

  it("returns null when nothing is visible", () => {
    document.body.innerHTML = `<button id="a"></button>`;
    expect(findTarget(["#a"])).toBeNull();
  });
});
