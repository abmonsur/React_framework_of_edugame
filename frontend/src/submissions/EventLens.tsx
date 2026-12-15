import { useMemo, useState } from "react";
import { SelectedEvent } from "./SelectedEvent";
import { lensGraph, relationshipsByEvent } from "./lensGraph";
import { useSubmissionReference } from "./context";
import { LensGraph } from "./GraphLens";
import type { Submission } from "./types";
export function EventLens({ submissions, identity }: {
    submissions: Submission[];
    identity: string;
}) {
    const reference = useSubmissionReference();
    const relationships = useMemo(() => relationshipsByEvent(lensGraph(submissions, reference.userName)),
        [submissions, reference]);
    const events = submissions.map(alt => alt.proposal.metadata?.puzzle).find(p => p?.events.length)?.events || [];
    const [selected, setSelected] = useState(() => {
        try {
            return sessionStorage.getItem(`mosaic:event-selection:${identity}`) || "";
        }
        catch {
            return "";
        }
    });
    const current = events.find(event => event.id === selected) || events[0];
    if (!current)
        return <div className="mp-comparison-empty">No events are available for this puzzle.</div>;
    return <div className="mp-event-lens"><aside className="mp-event-lens-sidebar"><div className="mp-event-lens-sidebar-heading"><strong>Events</strong><span>Select an event</span></div><div className="mp-event-lens-list">{[...events].sort((a, b) => Number(a.order || 0) - Number(b.order || 0)).map(event => {
            const number = Number(event.order || 0) + 1, count = relationships.get(event.id)?.length || 0;
            return <button key={event.id} className={event.id === current.id ? "active" : ""} aria-pressed={event.id === current.id} onClick={() => {
                    setSelected(event.id);
                    try {
                        sessionStorage.setItem(`mosaic:event-selection:${identity}`, event.id);
                    }
                    catch { /* Optional. */ }
                }}><span className="mp-event-lens-number">{number}</span><span className="mp-event-lens-event-text"><strong>{event.trigger || event.sceneLabel || `Event ${number}`}</strong><small>Event {number}</small></span><span className="mp-event-lens-count" title={`${count} connection${count === 1 ? "" : "s"}`}>{count}</span></button>;
        })}</div></aside><div className="mp-event-lens-content"><SelectedEvent action={current.trigger}/><div className="mp-event-connections-graph"><LensGraph identity={`${identity}:${current.id}`} submissions={submissions} eventId={current.id}/></div></div></div>;
}
