import { retainConnectionEvidence } from "./evidence";
import { describePuzzleArguments } from "./arguments";
import type { PuzzleProgress } from "../types/contracts";
import type { Argument, PuzzleData, PuzzleModel, Snapshot } from "./types";
export const relation = (role: string) => ({ agent: "does", patient: "acts on", location: "happens at", time: "happens when" }[role] || "relates to");
export function describePuzzle(input: PuzzleData): PuzzleModel {
  const data: PuzzleData = {
    ...input,
    events: (input.events || []).map((event, index) => ({ ...event, id: event.id || `event-${index+1}`, order: Number.isFinite(event.order) ? event.order : index, trigger: event.trigger || "Not specified", scene_index: Number.isFinite(event.scene_index) ? event.scene_index : index })).sort((a,b) => a.order-b.order),
    scenes: input.scenes || [],
  };
  return { data, ...describePuzzleArguments(data) };
}
// Draft identity excludes story/image payloads: placement recovery must not
// duplicate imported image data in the browser's small session-storage quota.
export function draftIdentity(model: PuzzleModel) {
  const original = [model.data.events.map(({ id, order, trigger }) => ({ id, order, trigger })), model.arguments];
  return JSON.stringify(model.data.argumentModelVersion === 2 ? [...original, 2, model.data.semanticArguments] : original);
}
export function emptySnapshot(): Snapshot { return { version: 2, placedEvents: [], slots: [], loosePieces: [] }; }
export function normalizeSnapshot(model: PuzzleModel, raw?: PuzzleProgress | null): Snapshot {
  const knownEvents = new Set(model.data.events.map(event => event.id));
  const knownArgs = new Set(model.arguments.map(arg => arg.id)); const knownPieces = new Set(model.pieces.map(piece => piece.id));
  const loosePieces = (raw?.loosePieces || []).filter(entry => knownPieces.has(String(entry.pieceId))).map(entry => ({ pieceId: String(entry.pieceId), left: String(entry.left || ""), top: String(entry.top || "") }));
  const placed = new Set<string>(); const slots = (raw?.slots || []).filter(entry => knownArgs.has(String(entry.slotId)) && knownPieces.has(String(entry.pieceId))).map(entry => {
    const pieceId = String(entry.pieceId);
    const mode = entry.mode === "connected" || loosePieces.some(piece => piece.pieceId === pieceId) || (!entry.mode && placed.has(pieceId)) ? "connected" as const : "placed" as const;
    if (mode === "placed") placed.add(pieceId);
    return { slotId: String(entry.slotId), pieceId, mode, ...(model.data.argumentModelVersion === 2 ? { connectionId: JSON.stringify([String(entry.slotId), pieceId]) } : {}) };
  });
  let placedEvents = (raw?.placedEvents || []).filter(entry => knownEvents.has(entry.eventId)).map(entry => ({ ...entry, left: entry.left || "", top: entry.top || "" }));
  if (!placedEvents.length) placedEvents = [...new Set(slots.map(slot => model.arguments.find(arg => arg.id === slot.slotId)!.eventId))].map((eventId,index) => ({ eventId, left: `${32+index%2*480}px`, top: `${32+Math.floor(index/2)*360}px` }));
  return retainConnectionEvidence({ version: model.data.argumentModelVersion === 2 ? 3 : 2, placedEvents, slots, loosePieces, ...(model.data.argumentModelVersion === 2 && raw?.evidence ? { evidence: structuredClone(raw.evidence) } : {}) });
}
export const signature = (snapshot: PuzzleProgress | null | undefined) => JSON.stringify([snapshot?.placedEvents || [], snapshot?.slots || [], snapshot?.loosePieces || [], ...(snapshot?.evidence ? [snapshot.evidence] : [])]);
export function place(model: PuzzleModel, snapshot: Snapshot, slotId: string, pieceId: string, connected = false): Snapshot {
  const target = model.arguments.find(arg => arg.id === slotId);
  if (!target || !model.pieces.some(piece => piece.id === pieceId) || !snapshot.placedEvents.some(event => event.eventId === target.eventId)) return snapshot;
  // Version 2 cards are reusable; historical placement semantics stay unchanged.
  const slots = snapshot.slots.filter(slot => slot.slotId !== slotId && (model.data.argumentModelVersion === 2 || connected || slot.pieceId !== pieceId));
  return retainConnectionEvidence({ ...snapshot, slots: [...slots, { slotId, pieceId, mode: connected ? "connected" : "placed", ...(model.data.argumentModelVersion === 2 ? { connectionId: JSON.stringify([slotId, pieceId]) } : {}) }], loosePieces: connected ? snapshot.loosePieces : snapshot.loosePieces.filter(piece => piece.pieceId !== pieceId) });
}
export function buildProposal(model: PuzzleModel, snapshot: Snapshot) {
  const real = new Map(model.arguments.map(arg => [arg.id, arg])); const pieces = new Map(model.pieces.map(arg => [arg.id, arg]));
  const visibleArgs = snapshot.placedEvents.flatMap(event => model.arguments.filter(arg => arg.eventId === event.eventId));
  const changes: { action: "add"; edge: { source: string; target: string; label: string } }[] = [];
  const boardEdges: Record<string, unknown>[] = []; const skipped: Record<string, unknown>[] = []; let filledCount = 0;
  for (const target of visibleArgs) {
    const slot = snapshot.slots.find(entry => entry.slotId === target.id); const piece = slot ? pieces.get(slot.pieceId) : undefined;
    if (!piece) { skipped.push({ slot: target.id, reason: "empty" }); continue; }
    filledCount++;
    if (!real.has(piece.id) && !piece.semantic) { skipped.push({ slot: target.id, placedArgumentId: piece.id, placedLabel: piece.value, reason: "not a graph node" }); continue; }
    const edge = { source: `${target.eventId}:action`, target: piece.id, label: relation(target.role) };
    changes.push({ action: "add", edge });
    boardEdges.push({ expectedSlotId: target.id, expectedRole: target.role, expectedValue: target.value, placedArgumentId: piece.id, placedRole: piece.role, placedValue: piece.value, edge });
  }
  const events = model.data.events.map(event => ({ id: event.id, order: event.order, trigger: event.trigger, description: event.source_text || event.description || "", sceneLabel: `Scene ${Number(event.scene_index ?? event.order ?? 0)+1}`, slots: model.arguments.filter(arg => arg.eventId === event.id).map(arg => {
    const slot = snapshot.placedEvents.some(e => e.eventId === event.id) ? snapshot.slots.find(entry => entry.slotId === arg.id) : undefined;
    const piece: Argument | undefined = slot ? pieces.get(slot.pieceId) : undefined;
    return { slotId: arg.id, role: arg.role, label: arg.label, relation: relation(arg.role), placedArgumentId: piece?.id || "", placedRole: piece?.role || "", placedValue: piece?.value || "", mode: slot?.mode || "placed", filled: Boolean(piece), graphNode: Boolean(piece && (real.has(piece.id) || piece.semantic)) };
  }) }));
  const loose = snapshot.loosePieces.map(entry => pieces.get(entry.pieceId)).filter((piece): piece is Argument => Boolean(piece));
  const unplacedPieces = [...loose, ...model.pieces.filter(piece => !snapshot.loosePieces.some(entry => entry.pieceId === piece.id))].filter(piece => !snapshot.slots.some(slot => slot.pieceId === piece.id)).map(piece => ({ argumentId: piece.id, role: piece.role, value: piece.value }));
  return { changes, boardEdges, skipped, puzzle: { version: 1, events, unplacedPieces, filledCount, totalSlots: visibleArgs.length }, filledCount, placedCount: boardEdges.length, totalSlots: visibleArgs.length };
}
