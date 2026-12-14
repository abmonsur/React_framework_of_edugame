"use strict";
const { createHash } = require("node:crypto");

// Offsets use JavaScript UTF-16 code units in exactly the text shown by StoryPanel.
// Compute on read: never mutate or migrate a stored game to expose its source.
function storySource(game) {
  const data = game.puzzleData;
  if (data?.argumentModelVersion !== 2) return null;
  const text = String(data.story || (data.events || []).map(event => event.description).filter(Boolean).join("\n\n"));
  return {
    id: `story:${game.id}`, revision: createHash("sha256").update(text).digest("hex"),
    offsetUnit: "utf-16", text, available: Boolean(text.trim()),
  };
}
const connectionId = slot => JSON.stringify([slot.slotId, slot.pieceId]);
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const splitsSurrogate = (text, offset) => offset > 0 && offset < text.length
  && /[\uD800-\uDBFF]/.test(text[offset - 1]) && /[\uDC00-\uDFFF]/.test(text[offset]);

function validateEvidence(game, progress, fail, required = false) {
  const source = storySource(game);
  const configured = game.puzzleData?.evidenceRequiredPieceIds;
  const requiredPieces = Array.isArray(configured) ? new Set(configured) : null;
  // Games created before selective requirements existed retain their original
  // all-connections rule. An explicit empty list means evidence is optional.
  const requiredConnections = required
    ? progress.slots.filter(slot => requiredPieces === null || requiredPieces.has(slot.pieceId) || requiredPieces.has(slot.relationPieceId)).map(connectionId)
    : [];
  if (requiredConnections.length && !source?.available) fail(409, "Evidence cannot be submitted: this game has no usable story text.");
  const raw = progress.evidence;
  if (raw === undefined) {
    if (requiredConnections.length) fail(400, "The connections selected by your teacher require an evidence passage.");
    return progress;
  }
  if (!record(raw) || raw.version !== 1 || !record(raw.connections)) fail(400, "Malformed connection evidence.");
  const connections = new Set(progress.slots.map(connectionId));
  const normalized = Object.create(null);
  for (const [id, excerpts] of Object.entries(raw.connections)) {
    if (!connections.has(id)) fail(400, "Evidence refers to a deleted or changed connection.");
    if (!Array.isArray(excerpts) || excerpts.length > 20) fail(400, "Evidence must contain at most 20 passages per connection.");
    const seen = new Set();
    normalized[id] = excerpts.map(excerpt => {
      if (!record(excerpt) || !source || excerpt.sourceId !== source.id || excerpt.sourceRevision !== source.revision) fail(400, "Unknown or stale evidence source.");
      const { start, end } = excerpt;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > source.text.length || end - start > 10000 || splitsSurrogate(source.text, start) || splitsSurrogate(source.text, end)) fail(400, "Invalid evidence offsets.");
      const text = source.text.slice(start, end);
      if (!text.trim()) fail(400, "Evidence must include meaningful story text.");
      if (excerpt.text !== undefined && excerpt.text !== text) fail(400, "Evidence quotation does not match the story.");
      const span = `${start}:${end}`;
      if (seen.has(span)) fail(400, "Duplicate evidence passage.");
      seen.add(span);
      return { sourceId: source.id, sourceRevision: source.revision, start, end, text };
    });
  }
  if (requiredConnections.some(id => !normalized[id]?.length)) fail(400, "The connections selected by your teacher require an evidence passage.");
  return { ...progress, evidence: { version: 1, connections: normalized } };
}
module.exports = { storySource, validateEvidence };
