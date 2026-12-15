import { useMemo, useState } from "react";
import type { StoryEvidenceSource } from "@mosaic/shared";
import { useSubmissionReference } from "./context";
import { LensGraph } from "./GraphLens";
import { SelectedEvent } from "./SelectedEvent";
import { sourceRelationships } from "./sourceEvidence";
import type { Submission } from "./types";

export function SourceLens({ submissions, identity, source }: { submissions: Submission[]; identity: string; source?: StoryEvidenceSource }) {
  const reference = useSubmissionReference();
  const events = useMemo(() => sourceRelationships(submissions, reference.userName, source, reference.nodeLabel), [submissions, reference, source]);
  const [selection, setSelection] = useState(() => {
    try { return sessionStorage.getItem(`mosaic:source-event:${identity}`) || ""; } catch { return ""; }
  });
  const active = events.find(event => event.id === selection) || events[0];
  return <section className="source-evidence-lens" aria-label="Submitted source evidence">
    {!active ? <div className="mp-lens-empty">No submitted connections to compare yet.</div> : <>
      <div className="mp-event-lens source-evidence-layout">
        <aside className="mp-event-lens-sidebar" aria-label="Source evidence events">
          <div className="mp-event-lens-sidebar-heading"><strong>Events</strong><span>Select an event</span></div>
          <div className="mp-event-lens-list">{events.map(event => {
            const count = event.count;
            const number = event.order === Number.MAX_SAFE_INTEGER ? "—" : event.order + 1;
            return <button key={event.id} type="button" data-source-event-id={event.id} className={event.id === active.id ? "active" : ""} aria-pressed={event.id === active.id} aria-label={`${event.label}, ${count} unique connection${count === 1 ? "" : "s"}`} onClick={() => {
              setSelection(event.id);
              try { sessionStorage.setItem(`mosaic:source-event:${identity}`, event.id); } catch { /* Optional view preference. */ }
            }}><span className="mp-event-lens-number">{number}</span><span className="mp-event-lens-event-text"><strong>{event.action}</strong><small>Event {number}</small></span><span className="mp-event-lens-count" title={`${count} unique connection${count === 1 ? "" : "s"}`}>{count}</span></button>;
          })}</div>
        </aside>
        <div className="mp-event-lens-content">
          <SelectedEvent action={active.action}/>
          {active.players.length > 0 && <LensGraph source eventId={active.id} identity={`${identity}:${active.id}`}
            submissions={submissions.filter(s => active.players.some(p => p.id === s.playerId))}/>}
      {!active.players.length && <div className="mp-lens-empty">No submitted connections for this event.</div>}
      <div className="source-evidence-players">{active.players.map(player => <article key={player.id} className="source-evidence-player">
        <h3><span className="source-evidence-player-color" style={{ backgroundColor: player.color }} aria-hidden="true" />{player.name}<small>{player.connections.length} connection{player.connections.length === 1 ? "" : "s"}</small></h3>
        {player.connections.map(connection => <section key={connection.id} className="source-evidence-connection" aria-label={`Evidence for ${connection.label}`}>
          <h4>{connection.label}</h4>
          <strong>Supporting evidence</strong>
          {connection.passages.length ? connection.passages.map((passage, index) => <blockquote key={`${passage.sourceRevision}:${passage.start}:${passage.end}:${index}`}><p>{passage.text}</p></blockquote>) : <p className="source-evidence-empty">No evidence recorded</p>}
        </section>)}
      </article>)}</div>
        </div>
      </div>
    </>}
  </section>;
}
