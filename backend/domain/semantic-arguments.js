"use strict";
const { createHash } = require("node:crypto");
const normalize = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
function meaningful(value) {
  const text = normalize(value);
  return Boolean(text && !/^(?:not specified|null|none|undefined|n\/a|[-—–_]+)$/.test(text));
}
function catalogue(events) {
  const values = new Map();
  for (const event of events) {
    for (const role of ["agent", "patient", "location", "time"]) {
      const raw = event[role];
      const value = (Array.isArray(raw) ? raw.filter(meaningful).join(", ") : String(raw ?? "")).trim().replace(/\s+/g, " ");
      if (!meaningful(value)) continue;
      const key = normalize(value);
      if (!values.has(key)) values.set(key, { id: `arg-v2-${createHash("sha256").update(key).digest("hex")}`, value, normalizedValue: key, occurrences: [] });
      values.get(key).occurrences.push({ id: `${event.id}:${role}`, eventId: event.id, role });
    }
  }
  return [...values.values()];
}
function semanticTarget(game, id) {
  const args = game.puzzleData?.semanticArguments || [];
  return args.find(arg => arg.id === id || arg.occurrences.some(occ => occ.id === id))?.id || id;
}
function validateProgress(game, progress, fail) {
  const pieces = new Set(game.puzzleData.semanticArguments.map(arg => arg.id));
  const slots = new Set(game.puzzleData.events.flatMap(event => ["agent", "patient", "location", "time"].map(role => `${event.id}:${role}`)));
  const events = new Set(game.puzzleData.events.map(event => event.id));
  const placed = new Set(progress.placedEvents.map(event => event.eventId));
  if (progress.placedEvents.some(event => !events.has(event.eventId)) || placed.size !== progress.placedEvents.length) fail(400, "Unknown or duplicate event.");
  const seen = new Set();
  for (const slot of progress.slots) {
    const event = slot.slotId.slice(0, slot.slotId.lastIndexOf(":"));
    if (!slots.has(slot.slotId) || !pieces.has(slot.pieceId) || slot.relationPieceId && (!pieces.has(slot.relationPieceId) || slot.relationPieceId === slot.pieceId) || seen.has(slot.slotId) || !placed.has(event)) fail(400, "Invalid semantic argument connection.");
    seen.add(slot.slotId);
    slot.connectionId = JSON.stringify([slot.slotId, slot.pieceId]);
  }
  if (progress.loosePieces.some(piece => !pieces.has(piece.pieceId))) fail(400, "Unknown semantic argument.");
  return progress;
}
function submissionMetadata(game, progress) {
  const roles = { agent: ["Agent", "does"], patient: ["Patient", "acts on"], location: ["Where", "happens at"], time: ["When", "happens when"] };
  const pieces = new Map(game.puzzleData.semanticArguments.map(piece => [piece.id, piece]));
  const slots = new Map(progress.slots.map(slot => [slot.slotId, slot]));
  const relationFor = slot => pieces.get(slot?.relationPieceId)?.value || roles[slot.slotId.slice(slot.slotId.lastIndexOf(":") + 1)][1];
  const boardEdges = progress.slots.map(slot => ({ expectedSlotId: slot.slotId, placedArgumentId: slot.pieceId, placedValue: pieces.get(slot.pieceId).value, relationPieceId: slot.relationPieceId || "", connectionId: slot.connectionId, edge: { source: `${slot.slotId.slice(0, slot.slotId.lastIndexOf(":"))}:action`, target: slot.pieceId, label: relationFor(slot) } }));
  const totalSlots = progress.placedEvents.length * 4;
  return { boardEdges, filledCount: slots.size, placedCount: slots.size, totalSlots, skipped: [], offGraphPlacements: [], puzzle: {
    version: 1, filledCount: slots.size, totalSlots,
    events: game.puzzleData.events.map(event => ({ id: event.id, order: event.order, trigger: event.trigger, description: event.source_text || event.description || "", sceneLabel: `Scene ${Number(event.scene_index ?? event.order ?? 0)+1}`,
      slots: Object.entries(roles).map(([role, [label, relation]]) => { const slotId = `${event.id}:${role}`, slot = slots.get(slotId), piece = pieces.get(slot?.pieceId); return { slotId, role, label, relation: slot ? relationFor(slot) : relation, relationPieceId: slot?.relationPieceId || "", placedArgumentId: piece?.id || "", placedRole: piece ? "argument" : "", placedValue: piece?.value || "", mode: slot?.mode || "placed", filled: Boolean(piece), graphNode: Boolean(piece), connectionId: slot?.connectionId }; }),
    })),
    unplacedPieces: [...pieces.values()].filter(piece => !progress.slots.some(slot => slot.pieceId === piece.id || slot.relationPieceId === piece.id)).map(piece => ({ argumentId: piece.id, role: "argument", value: piece.value })),
  } };
}
module.exports = { catalogue, semanticTarget, validateProgress, submissionMetadata };
