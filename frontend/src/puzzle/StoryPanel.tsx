import { Fragment, useState, type PointerEvent, type ReactNode, type RefObject } from "react";
import { ensureStoryCaret, moveStorySelection, storySegments } from "./storySelection";
import type { PuzzleData, PuzzleEdgePiece, PuzzleEvent, Scene } from "./types";
export function SceneImage({ scene }: { scene?: Scene }) {
  const [failed, setFailed] = useState<string | null>(null);
  return scene?.image_url && failed !== scene.image_url ? <img draggable={false} key={scene.image_url} src={scene.image_url} alt={scene.title || "Story scene"} onError={() => setFailed(scene.image_url || "")} /> : <span>{scene?.title || "Scene image unavailable"}</span>;
}
export function StoryPanel({ data, solution, storyRef, evidence }: { data: PuzzleData; solution: boolean; storyRef?: RefObject<HTMLDivElement | null>; evidence?: ReactNode }) {
  const story = data.story || data.events.map(event => event.description).filter(Boolean).join("\n\n");
  return <div className={`story-reader${evidence ? " has-story-evidence" : ""}`}><div className="section-heading"><h2 id="reactStoryTitle">{solution ? data.title || "Story" : evidence ? "Story Source" : "Read the Story"}</h2></div>{!solution && <p className="initial-proposal-story-help">{evidence ? "Read, connect, and support your reasoning. Select a connection, then highlight story passages to save as evidence." : "Read the story carefully, then build your interpretation using the events and arguments below."}</p>}<div ref={storyRef} id="reactStoryText" className={`story-text${evidence ? " story-evidence-source" : ""}`} tabIndex={evidence ? 0 : undefined} role={evidence ? "region" : undefined} aria-label={evidence ? "Story Source text; select a passage for evidence" : undefined} onFocus={event => {
    if (evidence && event.target === event.currentTarget) ensureStoryCaret(event.currentTarget, window.getSelection());
  }} onKeyDown={event => {
    if (!evidence || event.target !== event.currentTarget) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
      const range = document.createRange(); range.selectNodeContents(event.currentTarget);
      const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range); event.preventDefault();
    } else if (moveStorySelection(event.currentTarget, event.key, event.shiftKey, event.ctrlKey || event.altKey, event.metaKey)) event.preventDefault();
  }}>{evidence ? storySegments(story).map(segment => <Fragment key={segment.start}>{segment.paragraph ? <p>{segment.text}</p> : segment.text}</Fragment>) : story.split(/\n\s*\n/).filter(Boolean).map((paragraph,index) => <p key={index}>{paragraph}</p>)}</div>{evidence}</div>;
}
export function Storyboard({ scenes, solution }: { scenes: Scene[]; solution: boolean }) {
  const [open, setOpen] = useState(false);
  return <section className="storyboard-panel" aria-labelledby="reactStoryboardTitle" hidden={!solution}><div className="section-heading"><h2 id="reactStoryboardTitle">Generated Image Sequence</h2><button className="secondary" onClick={() => setOpen(!open)}>{open ? "Hide images" : "Show images"}</button></div><div id="reactStoryboard" className={`storyboard-strip ${open ? "" : "hidden"}`}>{[...scenes].sort((a,b) => a.order-b.order).map(scene => <article key={scene.id} className="storyboard-card"><div className="storyboard-art"><SceneImage scene={scene} /></div><div className="storyboard-copy"><span>Image {scene.order+1}</span><h3>{scene.title}</h3><p>{scene.text || "Generated visual clue for this part of the story."}</p></div></article>)}</div></section>;
}
export function EventCard({ event, scene, enabled, add, start, showImage = true }: { event: PuzzleEvent; scene?: Scene; enabled: boolean; add(): void; start?(event: PointerEvent): void; showImage?: boolean }) {
  return <article className={`puzzle-event-card${showImage ? "" : " puzzle-event-piece"}`} data-event-id={event.id} data-image={showImage ? "true" : "false"} role="button" aria-label={`Drag event ${event.trigger} onto the puzzle board`} aria-disabled={!enabled} tabIndex={enabled ? 0 : -1} onPointerDown={event => { if (enabled) start?.(event); }} onKeyDown={e => { if (enabled && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); add(); } }}>{showImage && <div className="puzzle-event-art"><SceneImage scene={scene} /></div>}<div className="puzzle-event-card-body">{showImage && <span className="argument-node-role">Action</span>}<strong>{event.trigger}</strong></div></article>;
}
export function EdgePieceCard({ piece, enabled, start }: { piece: PuzzleEdgePiece; enabled: boolean; start(event: PointerEvent): void }) {
  return <button type="button" className="puzzle-edge-piece" data-edge-piece-id={piece.id} disabled={!enabled} onPointerDown={event => { if (enabled) start(event); }} aria-label={`Drag edge label ${piece.value} onto an arrow`}><span>Arrow label</span><strong>{piece.value}</strong><small>Reusable</small></button>;
}
