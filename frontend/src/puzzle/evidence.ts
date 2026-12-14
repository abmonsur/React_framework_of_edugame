import type { ConnectionEvidence, EvidenceExcerpt, PuzzleProgress, StoryEvidenceSource } from "@mosaic/shared";
export const connectionId = (slotId: string, pieceId: string) => JSON.stringify([slotId, pieceId]);
// A structural edit must never transfer evidence to a different selected argument.
export function retainConnectionEvidence<T extends PuzzleProgress>(snapshot: T): T {
  if (!snapshot.evidence) return snapshot;
  const live = new Set(snapshot.slots.map(slot => connectionId(String(slot.slotId), String(slot.pieceId))));
  const evidence: ConnectionEvidence = { version: 1, connections: Object.fromEntries(Object.entries(snapshot.evidence.connections || {}).filter(([id]) => live.has(id))) };
  return { ...snapshot, evidence };
}
// Stage 2 can call this through usePuzzleDraft.change(). No UI or separate state owner.
export function setConnectionEvidence<T extends PuzzleProgress>(snapshot: T, slotId: string, pieceId: string, passages: Pick<EvidenceExcerpt, "start" | "end">[], source: StoryEvidenceSource): T {
  if (!snapshot.slots.some(slot => slot.slotId === slotId && slot.pieceId === pieceId)) throw new Error("The connection no longer exists.");
  if (passages.length > 20) throw new Error("Use at most 20 passages per connection.");
  const seen = new Set<string>();
  const splitsSurrogate = (offset: number) => offset > 0 && offset < source.text.length && /[\uD800-\uDBFF]/.test(source.text[offset - 1]) && /[\uDC00-\uDFFF]/.test(source.text[offset]);
  const excerpts = passages.map(({ start, end }) => {
    if (!source.available || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > source.text.length || end - start > 10000 || splitsSurrogate(start) || splitsSurrogate(end) || !source.text.slice(start, end).trim()) throw new Error("Select a valid story passage.");
    const span = `${start}:${end}`;
    if (seen.has(span)) throw new Error("This passage is already attached.");
    seen.add(span);
    return { sourceId: source.id, sourceRevision: source.revision, start, end, text: source.text.slice(start, end) };
  });
  return retainConnectionEvidence({ ...snapshot, evidence: { version: 1, connections: { ...snapshot.evidence?.connections, [connectionId(slotId, pieceId)]: excerpts } } });
}

export function evidenceReadiness(snapshot: PuzzleProgress, source?: StoryEvidenceSource, requiredPieceIds?: string[]) {
  const missing: string[] = [];
  const required = requiredPieceIds === undefined ? snapshot.slots : snapshot.slots.filter(slot => requiredPieceIds.includes(String(slot.pieceId)) || requiredPieceIds.includes(String(slot.relationPieceId || "")));
  for (const slot of required) {
    const id = connectionId(String(slot.slotId), String(slot.pieceId));
    const passages = snapshot.evidence?.connections[id];
    try {
      if (!source?.available || snapshot.evidence?.version !== 1 || !passages?.length || passages.some(passage => passage.sourceId !== source.id || passage.sourceRevision !== source.revision || passage.text !== source.text.slice(passage.start, passage.end))) throw new Error("Missing or stale evidence.");
      setConnectionEvidence(snapshot, String(slot.slotId), String(slot.pieceId), passages, source);
    } catch { missing.push(id); }
  }
  return { missing, covered: required.length - missing.length, required: required.length, ready: !missing.length && (!required.length || Boolean(source?.available)) };
}
