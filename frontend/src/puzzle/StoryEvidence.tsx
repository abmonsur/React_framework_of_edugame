import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { connectionId, evidenceReadiness, setConnectionEvidence } from "./evidence";
import { useEvidenceHighlight } from "./useEvidenceHighlight";
import { readStorySelection, type StoryPassage } from "./storySelection";
import type { PuzzleModel, Snapshot } from "./types";
export function connectionLabel(model: PuzzleModel, snapshot: Snapshot, id: string) {
  const index = snapshot.slots.findIndex(slot => connectionId(slot.slotId, slot.pieceId) === id);
  const slot = snapshot.slots[index]; if (!slot) return "No connection selected";
  const argument = model.pieces.find(piece => piece.id === slot.pieceId);
  const target = model.arguments.find(arg => arg.id === slot.slotId);
  const event = model.data.events.find(event => event.id === target?.eventId);
  return `${argument?.value || "Argument"} → Event ${model.data.events.findIndex(item => item.id === event?.id) + 1}: ${event?.trigger || "Event"}`;
}
export function StoryEvidence({ model, snapshot, story, activeId, select, change, editable, status }: {
  model: PuzzleModel; snapshot: Snapshot; story: RefObject<HTMLDivElement | null>; activeId: string;
  select(id: string): void; change(update: (snapshot: Snapshot) => Snapshot): void; editable: boolean; status: string;
}) {
  const source = model.data.evidenceSource!;
  const toolbar = useRef<HTMLElement>(null);
  const [pending, setPending] = useState<StoryPassage | null>(null);
  const [error, setError] = useState(""); const [message, setMessage] = useState("");
  const selected = useRef<StoryPassage | null>(null);
  const frozen = useRef<{ passage: StoryPassage | null; target: string } | null>(null);
  const requiredPieceIds = model.data.evidenceRequiredPieceIds;
  const requiredSlots = snapshot.slots.filter(slot => requiredPieceIds === undefined || requiredPieceIds.includes(slot.pieceId) || requiredPieceIds.includes(String(slot.relationPieceId || "")));
  const active = requiredSlots.find(slot => connectionId(slot.slotId, slot.pieceId) === activeId);
  const savedPassages = snapshot.evidence?.connections?.[activeId];
  const excerpts = Array.isArray(savedPassages) ? savedPassages : [];
  useEvidenceHighlight(story, source, excerpts);
  const readiness = useMemo(() => evidenceReadiness(snapshot, source, requiredPieceIds), [snapshot, source, requiredPieceIds]);
  const cancel = () => { selected.current = null; frozen.current = null; setPending(null); setError(""); setMessage("Selection cancelled."); const selection = window.getSelection(); if (selection?.anchorNode && story.current?.contains(selection.anchorNode)) selection.removeAllRanges(); };
  useEffect(() => {
    selected.current = null; frozen.current = null; setPending(null); setError(""); setMessage("");
    const selection = window.getSelection();
    if (selection?.anchorNode && story.current?.contains(selection.anchorNode)) selection.removeAllRanges();
  }, [activeId, source.revision, editable]);
  useEffect(() => {
    const capture = () => {
      const selection = window.getSelection();
      // Tab into a toolbar button can collapse a native selection. Keep the last
      // verified range; a new noncollapsed outside selection always invalidates it.
      if (selection?.isCollapsed && toolbar.current?.contains(document.activeElement)) return;
      try {
        const passage = story.current ? readStorySelection(story.current, source, selection) : null;
        const previous = selected.current;
        selected.current = passage; setPending(passage);
        if (previous?.start !== passage?.start || previous?.end !== passage?.end || previous?.text !== passage?.text) setError("");
      } catch (failure) {
        selected.current = null; setPending(null);
        // Ignore selections elsewhere until a connection is an actual target.
        setError(activeId ? (failure as Error).message : "");
      }
    };
    if (!editable) return;
    document.addEventListener("selectionchange", capture);
    return () => document.removeEventListener("selectionchange", capture);
  }, [editable, activeId, source.id, source.revision, story]);
  const add = () => {
    const saved = frozen.current; frozen.current = null;
    const passage = saved?.target === activeId ? saved.passage : selected.current;
    if (!active || !passage) { setError("Select a connection and highlight a story passage first."); return; }
    try {
      change(value => {
        if (!value.slots.some(slot => connectionId(slot.slotId, slot.pieceId) === activeId)) throw new Error("The connection changed. Select it again.");
        const current = value.evidence?.connections[activeId] || [];
        if (current.some(item => item.sourceId !== source.id || item.sourceRevision !== source.revision || item.text !== source.text.slice(item.start, item.end))) throw new Error("Saved evidence is stale. Remove the old passages and select them again.");
        return setConnectionEvidence(value, active.slotId, active.pieceId, [...current, passage], source);
      });
      cancel(); setMessage("Evidence added. Changes autosave with your draft.");
    } catch (failure) { setError((failure as Error).message); }
  };
  return <section ref={toolbar} className="story-evidence" aria-label="Connection evidence">
    <div className="story-evidence-heading"><strong>Required connection evidence</strong><span className="story-evidence-completion" role="status" aria-live="polite">{readiness.covered} of {readiness.required} required connections have evidence</span></div>
    <label className="story-evidence-target">Connection<select aria-label="Active evidence connection" value={activeId} disabled={!editable || !requiredSlots.length} onChange={event => select(event.target.value)}>{!requiredSlots.length && <option value="">No current connections require evidence</option>}{requiredSlots.map(slot => { const id = connectionId(slot.slotId, slot.pieceId); return <option key={id} value={id}>{connectionLabel(model, snapshot, id)}</option>; })}</select></label>
    <div className="story-evidence-meta"><span>{active ? (readiness.missing.includes(activeId) ? "Needs evidence" : `${excerpts.length} saved passage${excerpts.length === 1 ? "" : "s"}`) : "Choose a connection to begin"}</span><span>{status}</span></div>
    <div className="story-evidence-actions"><button type="button" disabled={!editable || !active || !pending || !source.available} onPointerDown={() => { frozen.current = { passage: selected.current, target: activeId }; }} onMouseDown={event => event.preventDefault()} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") frozen.current = { passage: selected.current, target: activeId }; }} onClick={add}>Add Evidence</button><button type="button" className="secondary" disabled={!editable || !pending} onClick={cancel}>Cancel Selection</button><span>Highlight a passage, then add it. Keyboard: Shift + Arrow keys in the story.</span></div>
    {pending && <p className="story-evidence-selection">Selected: <q>{pending.text}</q></p>}
    {!source.available && <p role="alert">This game has no usable story text. Ask your teacher before submitting.</p>}
    {error && <p role="alert">{error}</p>}<span className="story-evidence-announcement" role="status" aria-live="polite">{message}</span>
    {!!readiness.missing.length && <details><summary>{readiness.missing.length} connections still need evidence</summary><ul>{readiness.missing.map(id => <li key={id}><button type="button" className="secondary" disabled={!editable} onClick={() => select(id)}>{connectionLabel(model, snapshot, id)}</button></li>)}</ul></details>}
    <div className="story-evidence-passages"><strong>Saved evidence</strong>{!excerpts.length ? <p>No evidence attached yet.</p> : <ol>{excerpts.map((excerpt, index) => <li key={`${excerpt.sourceRevision}:${excerpt.start}:${excerpt.end}`}><blockquote>{excerpt.text}</blockquote><button type="button" className="secondary" title="Remove Evidence" aria-label={`Remove evidence passage ${index + 1}`} disabled={!editable} onClick={() => {
      change(value => ({ ...value, evidence: { version: 1, connections: { ...value.evidence?.connections, [activeId]: (value.evidence?.connections[activeId] || []).filter(item => item.sourceId !== excerpt.sourceId || item.sourceRevision !== excerpt.sourceRevision || item.start !== excerpt.start || item.end !== excerpt.end) } } }));
      setMessage("Evidence removed. Changes autosave with your draft."); setError("");
    }}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></svg></button></li>)}</ol>}</div>
  </section>;
}
