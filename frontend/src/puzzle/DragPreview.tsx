import type { RefObject } from "react";
import type { Gesture } from "./usePuzzlePointer";
export function DragPreview({ root, gesture, label }: { root: RefObject<HTMLElement | null>; gesture: Gesture | null; label: string }) {
  // Board cards move in place (see dragOffset); relation labels and tray cards use a chip.
  const preview = gesture?.kind === "relation" || gesture?.kind === "event" && !gesture.fromBoard || gesture?.kind === "piece" && !gesture.fromBoard;
  if (!gesture?.moved || !preview || !root.current) return null;
  const bounds = root.current.querySelector(".puzzle-layout")!.getBoundingClientRect();
  const clip = `inset(${Math.max(0,bounds.top)}px ${Math.max(0,window.innerWidth-bounds.right)}px ${Math.max(0,window.innerHeight-bounds.bottom)}px ${Math.max(0,bounds.left)}px)`;
  return <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 50, clipPath: clip }} aria-hidden="true"><div className="story-argument-drag-chip" style={{ left: gesture.x+12, top: gesture.y+12 }}>{label}</div></div>;
}
