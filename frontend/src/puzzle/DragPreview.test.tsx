import { it, expect } from "vitest";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { DragPreview } from "./DragPreview";
import { eventTarget } from "./eventTarget";
import type { Gesture } from "./usePuzzlePointer";

it("centers the event preview on the same client point used for a holder drop", () => {
  const host = document.createElement("div");
  host.innerHTML = `<div class="puzzle-layout" data-puzzle-viewport>
    <div class="story-midpoint" data-story-link="pair"><button><strong>Drop event here</strong></button></div>
  </div>`;
  host.style.transform = "scale(0.75)";
  document.body.append(host);
  const viewport = host.querySelector(".puzzle-layout")!;
  const holder = host.querySelector(".story-midpoint")!;
  viewport.getBoundingClientRect = () => new DOMRect(40, 50, 800, 550);
  holder.getBoundingClientRect = () => new DOMRect(200, 150, 144, 36);
  const gesture: Gesture = {kind:"event", id:"e", pointerId:1, startX:0, startY:0, x:272, y:168,
    moved:true, over:null, originX:0, originY:0, fromBoard:false, fromSlot:null};
  const root = createRoot(document.createElement("div"));
  try {
    flushSync(() => root.render(<DragPreview root={{current:host}} gesture={gesture} label="Generate"/>));
    const chip = document.querySelector<HTMLElement>(".story-argument-drag-chip")!;
    expect(chip.style.pointerEvents).toBe("none");
    expect(chip.parentElement!.style.pointerEvents).toBe("none");
    expect(chip.style.transform).toBe("translate(-50%, -50%)");
    expect(parseFloat(chip.style.left)).toBe(gesture.x);
    expect(parseFloat(chip.style.top)).toBe(gesture.y);
    // A directly hit holder must work even before the SVG has a screen matrix.
    for (const x of [200,272,344]) for (const y of [150,168,186]) {
      expect(eventTarget(host,x,y)).toBe("pair");
    }
    expect(eventTarget(host,272,217.5)).toBeNull();
  } finally {
    root.unmount();
    host.remove();
  }
});
