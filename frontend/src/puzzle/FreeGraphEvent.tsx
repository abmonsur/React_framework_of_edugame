import type { PointerEvent, ReactNode } from "react";
import { SceneImage } from "./StoryPanel";
import type { PuzzleEvent, Scene } from "./types";

export function FreeGraphEvent({ event, scene, position, offset, edges, next, active, selectedPiece, startMove, startConnect, beginConnect, connectSelected, children }: {
  event: PuzzleEvent;
  scene?: Scene;
  position: { left: string; top: string };
  offset?: { x: number; y: number };
  edges: { id: string; role: string; pieceId: string; anchorX?: number; anchorY?: number }[];
  next?: { id: string; role: string };
  active: string | null;
  selectedPiece: string | null;
  startMove(event: PointerEvent): void;
  startConnect(event: PointerEvent, id: string): void;
  beginConnect(id: string): void;
  connectSelected(id: string): void;
  children?: ReactNode;
}) {
  return <section className={`free-graph-event${offset ? " is-moving" : ""}`} data-event-piece={event.id} data-event-id={event.id} style={{ left: position.left, top: position.top, ...(offset ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : {}) }} aria-label={`Event: ${event.trigger}`}>
    <div className="free-graph-event-drag" onPointerDown={startMove} title="Drag to move this event">
      <div className="event-action-art"><SceneImage scene={scene} /></div>
      <div className="free-graph-event-copy"><span>Event</span><strong>{event.trigger}</strong><small>Drag to move</small></div>
    </div>
    <div className="free-graph-connectors" aria-label="Arrow controls">
      {edges.map(edge => <span key={edge.id} className="graph-event-edge-anchor" data-edge-id={edge.id} data-edge-role={edge.role} data-connected-piece-id={edge.pieceId} data-target-anchor-x={edge.anchorX} data-target-anchor-y={edge.anchorY} />)}
      <span className="free-graph-connectors-title">Connections</span>
      {next ? <button type="button" className={`graph-event-handle ${active === next.id ? "is-active" : ""}`} data-edge-id={next.id} data-edge-role={next.role} aria-label={selectedPiece ? "Connect selected puzzle piece" : "Draw an arrow to a puzzle piece"} aria-pressed={active === next.id} onPointerDown={pointer => { if (selectedPiece) { pointer.preventDefault(); pointer.stopPropagation(); } else startConnect(pointer,next.id); }} onClick={() => { if (selectedPiece) connectSelected(next.id); }} onKeyDown={keyboard => { if (keyboard.key === "Enter" || keyboard.key === " ") { keyboard.preventDefault(); selectedPiece ? connectSelected(next.id) : beginConnect(next.id); } }}><span>Draw arrow</span><b aria-hidden="true">↗</b></button> : <small>4 arrows used</small>}
      <small>Drop the arrow exactly where it should attach.</small>
    </div>
    {children}
  </section>;
}
