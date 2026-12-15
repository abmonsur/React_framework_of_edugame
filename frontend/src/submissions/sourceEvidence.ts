import { lensGraph, relationshipsByEvent } from "./lensGraph";
import type { EvidenceExcerpt, StoryEvidenceSource } from "@mosaic/shared";
import type { Submission } from "./types";

export interface SourceConnection {
  id: string;
  label: string;
  eventId: string;
  eventLabel: string;
  eventOrder: number;
  pieceId: string;
  argument: string;
  players: { id: string; name: string; color: string; passages: EvidenceExcerpt[] }[];
}
// Only finalized submissions supplied by the authorized comparison projection.
// Identity never depends on display text or the gold graph.
export function sourceConnections(submissions: Submission[], name: (id: string) => string, source?: StoryEvidenceSource, nodeLabel: (id: string) => string = () => "Story element"): SourceConnection[] {
  const groups = new Map<string, SourceConnection>();
  for (const submission of submissions) {
    const metadata = submission.proposal.metadata;
    const progress = metadata?.puzzleProgress || metadata?.puzzle?.progress;
    if (progress && metadata?.puzzle?.events) {
      for (const assignment of progress.slots) {
        const slotId = String(assignment.slotId || ""), argumentId = String(assignment.pieceId || "");
        const event = metadata.puzzle.events.find(event => event.slots.some(slot => slot.slotId === slotId));
        const slot = event?.slots.find(slot => slot.slotId === slotId);
        if (!event || !slot || !argumentId) continue;
        const role = slot.role || slot.relation || slot.slotId;
        const id = JSON.stringify([event.id, role, argumentId]);
        const placement = submission.placements.find(item => item.slotId === slotId && item.pieceId === argumentId);
        const argument = placement?.piece.value || slot.placedValue || "Argument";
        const label = `${argument} → Event ${event.order + 1}: ${event.trigger}`;
        const group = groups.get(id) || { id, label, eventId: event.id, eventLabel: `Event ${event.order + 1} · ${event.trigger}`, eventOrder: event.order, pieceId: argumentId, argument, players: [] };
        const evidence = metadata.argumentModelVersion === 2 ? progress.evidence : undefined;
        const saved = evidence?.version === 1 ? evidence.connections?.[JSON.stringify([slotId, argumentId])] : undefined;
        const passages = Array.isArray(saved) ? saved : [];
        // Rendering never invents quotes, searches keywords, or reads private progress.
        const valid = passages.filter(passage => source?.available && passage.sourceId === source.id && passage.sourceRevision === source.revision && Number.isSafeInteger(passage.start) && Number.isSafeInteger(passage.end) && passage.start >= 0 && passage.end > passage.start && passage.end <= source.text.length && passage.text === source.text.slice(passage.start, passage.end));
        const player = group.players.find(player => player.id === submission.playerId);
        if (player) player.passages.push(...valid);
        else group.players.push({ id: submission.playerId, name: name(submission.playerId), color: submission.color, passages: valid });
        groups.set(id, group);
      }
    } else {
      // Pre-snapshot proposals keep their authoritative edge identities and attribution.
      for (const edge of submission.edges) {
        const id = JSON.stringify([edge.eventId || edge.source, edge.role || edge.label, edge.target]);
        const eventId = edge.eventId || edge.sourceEventId || edge.source.replace(/:action$/, "");
        const group = groups.get(id) || { id, label: `${nodeLabel(edge.target)} → ${nodeLabel(edge.source)}`, eventId, eventLabel: nodeLabel(edge.source), eventOrder: Number.MAX_SAFE_INTEGER, pieceId: edge.target, argument: nodeLabel(edge.target), players: [] };
        if (!group.players.some(player => player.id === submission.playerId)) group.players.push({ id: submission.playerId, name: name(submission.playerId), color: submission.color, passages: [] });
        groups.set(id, group);
      }
    }
  }
  const result = [...groups.values()];
  const counts = new Map<string, number>();
  const positions = new Map<string, number>();
  result.forEach(group => counts.set(group.label, (counts.get(group.label) || 0) + 1));
  return result.map(group => {
    const number = (positions.get(group.label) || 0) + 1;
    positions.set(group.label, number);
    return (counts.get(group.label) || 0) > 1 ? { ...group, label: `${group.label} (${number})` } : group;
  });
}

export interface SourceEvent {
  id: string;
  action: string;
  label: string;
  order: number;
  players: { id: string; name: string; color: string; connections: { id: string; pieceId: string; argument: string; passages: EvidenceExcerpt[] }[] }[];
}
// Reorganize the same finalized connections; never merge connections by their labels.
export function sourceEvents(submissions: Submission[], name: (id: string) => string, source?: StoryEvidenceSource, nodeLabel?: (id: string) => string): SourceEvent[] {
  const events = new Map<string, SourceEvent>();
  for (const submission of submissions) {
    for (const event of submission.proposal.metadata?.puzzle?.events || []) {
      if (!events.has(event.id)) events.set(event.id, { id: event.id, label: `Event ${event.order + 1} · ${event.trigger}`, action: event.trigger, order: event.order, players: [] });
    }
  }
  for (const connection of sourceConnections(submissions, name, source, nodeLabel)) {
    const event = events.get(connection.eventId) || { id: connection.eventId, label: connection.eventLabel, action: connection.eventLabel, order: connection.eventOrder, players: [] };
    for (const contributor of connection.players) {
      let player = event.players.find(player => player.id === contributor.id);
      if (!player) { player = { id: contributor.id, name: contributor.name, color: contributor.color, connections: [] }; event.players.push(player); }
      player.connections.push({ id: connection.id, pieceId: connection.pieceId, argument: connection.argument, passages: contributor.passages });
    }
    events.set(event.id, event);
  }
  return [...events.values()].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
}

// Saved passages belong to individual assignments. Join them to complete
// edges only after validating the source and matching the event and student.
export function sourceRelationships(submissions: Submission[], name: (id: string) => string,
  source: StoryEvidenceSource | undefined, nodeLabel: (id: string) => string) {
  const graph = lensGraph(submissions, name, undefined, true);
  const groups = relationshipsByEvent(graph);
  const label = (id: string) => {
    const value = graph.nodes.get(id);
    return value && value !== id ? value : nodeLabel(id);
  };
  return sourceEvents(submissions, name, source, nodeLabel).map(event => {
    const edges = groups.get(event.id) || [];
    const players = event.players.flatMap(player => {
      const connections = edges.filter(edge => edge.students.some(s => s.id === player.id)).map(edge => {
        const passages = new Map<string, EvidenceExcerpt>();
        for (const item of player.connections) {
          if (item.pieceId !== edge.a && item.pieceId !== edge.b) continue;
          // Both endpoints may cite the same passage in this story revision.
          for (const quote of item.passages) passages.set(quote.start + ":" + quote.end, quote);
        }
        return {id: edge.id, label: [label(edge.a), event.action, label(edge.b)].join(" — "),
          passages: [...passages.values()]};
      });
      return connections.length ? [{...player, connections}] : [];
    });
    return {...event, count: edges.length, players};
  });
}
