import { COLORS } from "../components/workspace-model";
import type { CollaborationGame, Change, Edge, Move } from "./types";
export const nodeLabel = (game: CollaborationGame, id = "") => game.nodes.find(node => node.id === id)?.label || game.puzzleData?.events.find(event => event.id === id)?.trigger || id;
export function describeChange(game: CollaborationGame, change: Change) {
  const label = (id?: string) => nodeLabel(game,id);
  if (change.type.startsWith("event_")) return `${change.type === "event_added" ? "Added" : "Removed"} event “${label(`${change.eventId}:action`)}”`;
  if (change.type.startsWith("argument_")) {
    const action = { argument_placed: "Placed", argument_removed: "Removed", argument_replaced: "Replaced", argument_connection_changed: "Changed connection for" }[change.type];
    return `${action} “${label(change.pieceId || change.previousPieceId)}” in ${label(change.slotId)}${change.eventId ? ` of event “${label(`${change.eventId}:action`)}”` : ""} (${change.mode || "removed"})${change.type === "argument_replaced" ? `; previously “${label(change.previousPieceId)}”` : ""}`;
  }
  return `${change.type.replaceAll("_", " ")}: ${label(change.source)} → ${label(change.target)} (${change.label})`;
}
export const proposalEdges = (game: CollaborationGame) => game.proposals.flatMap(proposal => (proposal.change.action === "batch" ? proposal.change.changes || [] : [proposal.change]).flatMap(change => { const edge = change.edge || change; return edge.source && edge.target && edge.label ? [{ edge: { source: edge.source, target: edge.target, label: edge.label }, playerId: proposal.playerId }] : []; }));
export const sameEdge = (a: Edge, b: Edge) => a.source === b.source && a.target === b.target && a.label === b.label;
export const latestMove = (game: CollaborationGame): Move | undefined => [...(game.collaborativeRecentMoves || [])].sort((a,b) => b.sequence-a.sequence).find(move => !move.undone);
export function affectedEvents(game: CollaborationGame, move?: Move) {
  return new Set((move?.changes || []).flatMap(change => [change.eventId, ...[change.source,change.target,change.slotId].map(id => game.puzzleData?.events.find(event => id?.startsWith(`${event.id}:`))?.id)].filter((id): id is string => Boolean(id))));
}

export function playerColor(game: CollaborationGame, id: string) { const index = game.players.filter(player => player.role === "student").findIndex(player => player.id === id); return index < 0 ? "#617189" : COLORS[index % COLORS.length]; }
