import type { Connection } from "./types";
export interface LensConnectionGroup { id: string; connection: Connection; contributors: Connection[] }
// Never infer identity from the target's display label. Historical puzzle edges
// recover their authoritative assignments from the finalized snapshot.
export function lensConnectionIdentity(connection: Connection, eventId: string): string {
  let slotId = "", argumentId = "";
  try {
    const pair: unknown = JSON.parse(connection.connectionId || "null");
    if (Array.isArray(pair) && pair.length === 2 && pair.every(value => typeof value === "string" && value)) [slotId, argumentId] = pair;
  } catch { /* Historical snapshot fallback below. */ }
  const proposal = connection.player.alternative.proposal;
  const progress = proposal?.metadata?.puzzleProgress || proposal?.metadata?.puzzle?.progress;
  if (!slotId) {
    const assignment = progress?.slots.find(slot => connection.id === `${proposal?.id}-${slot.slotId}`);
    if (assignment) { slotId = String(assignment.slotId); argumentId = String(assignment.pieceId); }
  }
  if (slotId && argumentId) {
    const event = proposal?.metadata?.puzzle?.events.find(event => event.slots.some(slot => slot.slotId === slotId));
    const slot = event?.slots.find(slot => slot.slotId === slotId);
    const divider = slotId.lastIndexOf(":");
    return JSON.stringify([event?.id || slotId.slice(0, divider) || eventId, slot?.role || slot?.relation || slotId.slice(divider + 1), argumentId]);
  }
  // Without authoritative assignment metadata, keep ambiguous legacy edges separate.
  return JSON.stringify(["unresolved", connection.player.alternative.id, connection.id, connection.source, connection.target, connection.label]);
}
export function groupLensConnections(connections: Connection[], eventId: string): LensConnectionGroup[] {
  const groups = new Map<string, LensConnectionGroup>();
  for (const connection of connections) {
    const id = lensConnectionIdentity(connection, eventId);
    const group = groups.get(id) || { id, connection, contributors: [] };
    const playerId = connection.player.alternative.proposal?.playerId || connection.player.alternative.id;
    if (!group.contributors.some(item => (item.player.alternative.proposal?.playerId || item.player.alternative.id) === playerId)) group.contributors.push(connection);
    groups.set(id, group);
  }
  return [...groups.values()];
}
