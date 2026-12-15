import { aggregate } from "./allConnections";
import type { Submission } from "./types";

// Pair endpoints only within the selection already provided to this lens.
// Display edges use labels, so recover stable piece IDs from their placements.
export function lensGraph(submissions: Submission[], name: (id: string) => string, eventId?: string, source = false) {
  const scoped = submissions.map(sub => {
    const metadata = sub.proposal.metadata;
    const progress = metadata?.puzzleProgress || metadata?.puzzle?.progress;
    const edges = sub.edges.map(edge => source && !edge.eventId
      ? {...edge, eventId: edge.sourceEventId || edge.source.replace(/:action$/, "")}
      : edge).filter(edge => !eventId || edge.eventId === eventId);
    const placements = sub.placements.filter(p => {
      if (eventId && p.eventId !== eventId) return false;
      if (source && progress && metadata?.puzzle?.events) {
        return progress.slots.some(s => s.slotId === p.slotId && s.pieceId === p.pieceId)
          && metadata.puzzle.events.some(e => e.id === p.eventId && e.slots.some(s => s.slotId === p.slotId));
      }
      return edges.some(e => e.eventId === p.eventId && (source ? e.target === p.pieceId :
        e.connectionId ? e.connectionId === JSON.stringify([p.slotId,p.pieceId]) : e.id === sub.proposal.id+"-"+p.slotId));
    });
    return {...sub, placements, edges};
  });
  return aggregate(scoped, name);
}

// Each aggregated edge is one unordered pair, independent of contributor count.
export function relationshipsByEvent(graph: ReturnType<typeof lensGraph>) {
  const groups = new Map<string, typeof graph.edges>();
  for (const edge of graph.edges) {
    const group = groups.get(edge.eventId) || [];
    group.push(edge);
    groups.set(edge.eventId, group);
  }
  return groups;
}
