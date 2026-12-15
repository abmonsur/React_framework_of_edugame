import type { RefObject } from "react";
import { createPortal } from "react-dom";
import type { Gesture } from "./usePuzzlePointer";

export function DragPreview({ root, gesture, label }: { root: RefObject<HTMLElement | null>; gesture: Gesture | null; label: string }) {
  const preview = gesture?.kind === "relation" || gesture?.kind === "event" && !gesture.fromBoard || gesture?.kind === "piece" && !gesture.fromBoard;
  if (!gesture?.moved || !preview || !root.current) return null;
  const bounds = root.current.querySelector(".puzzle-layout")!.getBoundingClientRect();
  const clip = `inset(${Math.max(0,bounds.top)}px ${Math.max(0,window.innerWidth-bounds.right)}px ${Math.max(0,window.innerHeight-bounds.bottom)}px ${Math.max(0,bounds.left)}px)`;
  // Event hits use client coordinates. Keep the visual center on that same
  // point even when the board or a containing panel has a CSS transform.
  const isEvent = gesture.kind === "event";
  const position = isEvent
    ? { left: gesture.x, top: gesture.y, transform: "translate(-50%, -50%)", opacity: gesture.over ? 0.35 : 1 }
    : { left: gesture.x+12, top: gesture.y+12 };
  const overlay = <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 50, clipPath: clip }} aria-hidden="true">
    <div className="story-argument-drag-chip" style={{ ...position, pointerEvents: "none" }}>{label}</div>
  </div>;
  return isEvent ? createPortal(overlay, root.current.ownerDocument.body) : overlay;
}
