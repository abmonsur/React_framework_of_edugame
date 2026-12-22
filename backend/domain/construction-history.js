"use strict";

const crypto = require("node:crypto");

function ensureHistory(game) {
  if (!Array.isArray(game.collaborativeRecentMoves)) game.collaborativeRecentMoves = [];
  if (!Array.isArray(game.constructionReceipts)) game.constructionReceipts = [];
  if (!("constructionLastUndo" in game)) game.constructionLastUndo = null;
  if (!Number.isSafeInteger(game.constructionRevision)) game.constructionRevision = 0;
  if (!Number.isSafeInteger(game.constructionSequence)) game.constructionSequence = 0;
  // Full (capped) move log for end-of-game badges; collaborativeRecentMoves keeps only the last 10.
  if (!Array.isArray(game.constructionMoveLog)) game.constructionMoveLog = [];
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}

function submissionIdentity(game, userId, input, fail) {
  ensureHistory(game);
  const requestId = input.requestId === undefined ? "" : String(input.requestId);
  if (input.requestId !== undefined && (!requestId.trim() || requestId.length > 128)) fail(400, "Invalid construction request ID.");
  const fingerprint = crypto.createHash("sha256").update(JSON.stringify(canonical(input))).digest("hex");
  const receipt = game.constructionReceipts.find(item => item.actorId === userId && item.requestId === requestId);
  if (requestId && receipt) {
    if (receipt.fingerprint !== fingerprint) fail(409, "Construction request ID was reused with different content.");
    return { duplicate: true };
  }
  if (input.constructionRevision !== undefined && input.constructionRevision !== game.constructionRevision) fail(409, "Construction changed. Refresh before submitting this move.");
  if (requestId && input.constructionRevision === undefined) fail(400, "Construction revision is required with a request ID.");
  return { requestId, fingerprint };
}

function acceptedChanges(before, game) {
  const changes = [];
  const oldProgress = before.collaborativePuzzleProgress || {};
  const progress = game.collaborativePuzzleProgress || {};
  const oldEvents = new Set((oldProgress.placedEvents || []).map(event => event.eventId));
  const events = new Set((progress.placedEvents || []).map(event => event.eventId));
  for (const eventId of events) if (!oldEvents.has(eventId)) changes.push({ type: "event_added", eventId });
  for (const eventId of oldEvents) if (!events.has(eventId)) changes.push({ type: "event_removed", eventId });
  const oldSlots = new Map((oldProgress.slots || []).map(slot => [slot.slotId, slot]));
  const slots = new Map((progress.slots || []).map(slot => [slot.slotId, slot]));
  for (const slotId of new Set([...oldSlots.keys(), ...slots.keys()])) {
    const old = oldSlots.get(slotId), slot = slots.get(slotId);
    if (old?.pieceId === slot?.pieceId && old?.mode === slot?.mode) continue;
    const eventId = (game.puzzleData?.events || []).find(event => slotId.startsWith(`${event.id}:`))?.id || "";
    changes.push({ type: !slot ? "argument_removed" : !old ? "argument_placed" : old.pieceId !== slot.pieceId ? "argument_replaced" : "argument_connection_changed",
      slotId, eventId, previousPieceId: old?.pieceId || "", pieceId: slot?.pieceId || "", previousMode: old?.mode || "", mode: slot?.mode || "" });
  }
  const oldEdges = new Map((before.sharedEdges || []).map(edge => [edge.id, edge]));
  const edges = new Map((game.sharedEdges || []).map(edge => [edge.id, edge]));
  for (const id of new Set([...oldEdges.keys(), ...edges.keys()])) {
    const old = oldEdges.get(id), edge = edges.get(id);
    if (old && edge && old.source === edge.source && old.target === edge.target && old.label === edge.label) continue;
    changes.push({ type: !edge ? "edge_removed" : !old ? "edge_added" : "edge_changed", edgeId: id,
      ...(old && edge ? { previous: { source: old.source, target: old.target, label: old.label } } : {}),
      ...(edge ? { source: edge.source, target: edge.target, label: edge.label } : { source: old.source, target: old.target, label: old.label }) });
  }
  return changes;
}

function recordTurn(game, user, before, identity = {}, kind = "construction") {
  ensureHistory(game);
  const sequence = ++game.constructionSequence;
  game.constructionRevision += 1;
  const record = { sequence, actorId: user.id, actorName: user.username, createdAt: new Date().toISOString(),
    requestId: identity.requestId || null, kind, changes: acceptedChanges(before, game) };
  game.collaborativeRecentMoves.push(record);
  game.collaborativeRecentMoves = game.collaborativeRecentMoves.slice(-10);
  game.constructionMoveLog.push({ sequence, actorId: user.id, kind, changes: record.changes });
  game.constructionMoveLog = game.constructionMoveLog.slice(-1000);
  before.historySequence = sequence;
  recordReceipt(game,user,identity,sequence);
}

function recordReceipt(game,user,identity,sequence) {
  if (identity.requestId) {
    game.constructionReceipts.push({ actorId: user.id, requestId: identity.requestId, fingerprint: identity.fingerprint, sequence });
    game.constructionReceipts = game.constructionReceipts.slice(-128);
  }
}

function resetHistory(game) {
  ensureHistory(game);
  game.collaborativeRecentMoves = [];
  game.constructionMoveLog = [];
  game.constructionReceipts = [];
  game.constructionLastUndo = null;
  game.constructionRevision += 1;
}

function recordUndo(game, user, snapshot) {
  ensureHistory(game);
  game.constructionRevision += 1;
  const undo = { actorId: user.id, actorName: user.username, createdAt: new Date().toISOString() };
  // An undo actor is known even when the old move snapshot has no attribution.
  game.constructionLastUndo = { ...undo, historySequence: snapshot.historySequence ?? null };
  const move = game.collaborativeRecentMoves.find(item => item.sequence === snapshot.historySequence);
  if (move) move.undone = undo;
  const logged = game.constructionMoveLog.find(item => item.sequence === snapshot.historySequence);
  if (logged) logged.undone = true;
}

module.exports = { ensureHistory, submissionIdentity, recordReceipt, recordTurn, resetHistory, recordUndo };
