import { useState } from "react";
import { ConnectionsGraph, ContributorLegend } from "./GraphLens";
import type { Submission } from "./types";
export function EventLens({ submissions, identity }: {
    submissions: Submission[];
    identity: string;
}) {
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
    const alternatives = submissions.map(alt => ({ ...alt, edges: alt.edges.filter(edge => edge.eventId === current.id) }));
    return <div className="mp-event-lens"><aside className="mp-event-lens-sidebar"><div className="mp-event-lens-sidebar-heading"><strong>Events</strong><span>Select an event</span></div><div className="mp-event-lens-list">{[...events].sort((a, b) => Number(a.order || 0) - Number(b.order || 0)).map(event => {
            const number = Number(event.order || 0) + 1, count = submissions.reduce((n, alt) => n + alt.edges.filter(edge => edge.eventId === event.id).length, 0);
            return <button key={event.id} className={event.id === current.id ? "active" : ""} aria-pressed={event.id === current.id} onClick={() => {
                    setSelected(event.id);
                    try {
                        sessionStorage.setItem(`mosaic:event-selection:${identity}`, event.id);
                    }
                    catch { /* Optional. */ }
                }}><span className="mp-event-lens-number">{number}</span><span className="mp-event-lens-event-text"><strong>{event.trigger || event.sceneLabel || `Event ${number}`}</strong><small>Event {number}</small></span><span className="mp-event-lens-count" title={`${count} connection${count === 1 ? "" : "s"}`}>{count}</span></button>;
        })}</div></aside><div className="mp-event-lens-content"><div className="mp-event-lens-selected-heading"><div><span>Selected event</span><strong>{current.trigger || current.sceneLabel || "Event"}</strong></div></div><div className="mp-event-connections-graph"><ContributorLegend alternatives={alternatives} onlyConnected/><ConnectionsGraph key={current.id} identity={`${identity}:${current.id}`} alternatives={alternatives}/></div></div></div>;
}
