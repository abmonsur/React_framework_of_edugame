import { GraphNode } from "./GraphNode";
import type { ReactNode } from "react";
import { ArgumentValue } from "./ArgumentCard";
import { SceneImage } from "./StoryPanel";
import type { Argument, PuzzleEvent, Scene } from "./types";
export function ArgumentTarget({ argument, solution, selected, over, connected, place, children }: { argument: Argument; solution: boolean; selected: boolean; over: boolean; connected: string | undefined; place(): void; children?: ReactNode }) {
  return <div className={`argument-branch ${argument.role}-branch`}><GraphNode className={`argument-node ${solution ? "solution-argument-node" : "argument-target-node argument-target-unlabelled"} ${argument.role}-node`} data-argument-id={argument.id}>
    {solution ? <><span className="argument-node-role">{argument.label}</span><ArgumentValue value={argument.value} /></> : <div className={`dropzone argument-dropzone ${selected ? "grid-slot-eligible" : ""} ${over ? "piece-over" : ""} ${connected ? "connected" : ""}`} data-accept-argument-id={argument.id} data-argument-label={argument.label} data-connected-piece-id={connected || undefined} role="button" tabIndex={0} aria-label={`Place ${argument.label} node`} onClick={event => { if (!(event.target as Element).closest(".argument-piece")) place(); }} onKeyDown={event => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); place(); } }}>{children || "Drop here"}</div>}
  </GraphNode></div>;
}
export function EventCluster({ event, number, scene, solution, children, nodeMeta }: { nodeMeta?: ReactNode; event: PuzzleEvent; number: number; scene?: Scene; solution: boolean; children: ReactNode }) {
  return <div className={`event-graph-cluster ${solution ? "" : "board-event-cluster grid-event-cluster"}`} data-event-id={event.id} role="group" aria-label={`Event ${number} — ${event.trigger}`}>
    {!solution && <div className="story-event-header" title={`Event ${number} — ${event.trigger}`}>Event {number} — {event.trigger}</div>}
    <GraphNode className="argument-node action-node event-action-node"><div className="event-action-art"><SceneImage scene={scene} /></div><span className="argument-node-role">Action</span><strong>{event.trigger}</strong>{nodeMeta}</GraphNode>{children}
  </div>;
}
