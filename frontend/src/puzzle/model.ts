import { links, disconnect } from "./links";
import { retainConnectionEvidence } from "./evidence";
import { describePuzzleArguments } from "./arguments";
import type { PuzzleProgress } from "../types/contracts";
import type { Argument, PuzzleData, PuzzleEdgePiece, PuzzleModel, Snapshot } from "./types";
export const relation = (role: string) => ({ agent: "does", patient: "acts on", location: "happens at", time: "happens when" }[role] || "relates to");
export function describePuzzle(input: PuzzleData): PuzzleModel {
  const data: PuzzleData = {
    ...input,
    events: (input.events || []).map((event, index) => ({ ...event, id: event.id || `event-${index+1}`, order: Number.isFinite(event.order) ? event.order : index, trigger: event.trigger || "Not specified", scene_index: Number.isFinite(event.scene_index) ? event.scene_index : index })).sort((a,b) => a.order-b.order),
    scenes: input.scenes || [],
  };
  const defaults = [...new Set(["does", "acts on", "happens at", "happens when"])].map((value, index) => ({ id: `default-edge-${index + 1}`, value }));
  const supplied = (data.edgePieces || []).map((piece, index) => ({ id: piece.id || `edge-${index + 1}`, value: piece.value?.trim() || "Relation" })).filter(piece => piece.value);
  // Edge labels deliberately have their own identity: a label can be placed on any
  // number of arrows, whereas every node card has a single board use.
  const edgePieces: PuzzleEdgePiece[] = [...defaults, ...supplied.filter(piece => !defaults.some(defaultPiece => defaultPiece.value.toLocaleLowerCase() === piece.value.toLocaleLowerCase()))];
  return { data, ...describePuzzleArguments(data), edgePieces };
}
export function withCustomEvents(model: PuzzleModel, snapshot?: Snapshot) {
  if (!snapshot?.customEvents?.length || !model.data.boardPieces) return model;
  const events = [...model.data.events];
  for (const event of snapshot.customEvents) {
    if (!events.some(e=>e.id===event.id)) events.push({...event,order:events.length,scene_index:-1});
  }
  return describePuzzle({...model.data,events});
}
// Draft identity excludes story/image payloads: placement recovery must not
// duplicate imported image data in the browser's small session-storage quota.
export function draftIdentity(model: PuzzleModel) {
  const original = [model.data.events.map(({ id, order, trigger }) => ({ id, order, trigger })), model.arguments];
  return JSON.stringify(model.data.argumentModelVersion === 2 ? [...original, 2, model.data.semanticArguments] : original);
}
export function emptySnapshot(): Snapshot { return { version: 2, placedEvents: [], slots: [], loosePieces: [] }; }
export function defaultEventPosition(index: number) {
  return { left: `${120 + (index % 3) * 520}px`, top: `${120 + Math.floor(index / 3) * 420}px` };
}
export function normalizeSnapshot(model: PuzzleModel, raw?: PuzzleProgress | null): Snapshot {
  const knownEvents = new Set(model.data.events.map(event => event.id));
  const knownArgs = new Set(model.arguments.map(arg => arg.id)); const knownPieces = new Set(model.pieces.map(piece => piece.id)); const knownEdgePieces = new Set(model.edgePieces.map(piece => piece.id));
  let placedEvents = (raw?.placedEvents || []).filter(entry => knownEvents.has(entry.eventId)).map((entry, index) => ({ eventId: entry.eventId, ...defaultEventPosition(index), ...(entry.left ? { left: entry.left } : {}), ...(entry.top ? { top: entry.top } : {}) }));
  const slots = (raw?.slots || []).filter(entry => knownArgs.has(String(entry.slotId)) && knownPieces.has(String(entry.pieceId))).map(entry => {
    const pieceId = String(entry.pieceId);
    const relationPieceId = knownEdgePieces.has(String(entry.relationPieceId)) ? String(entry.relationPieceId) : "";
    const anchorX = Number(entry.anchorX), anchorY = Number(entry.anchorY);
    return { slotId: String(entry.slotId), pieceId, mode: "connected" as const, ...(relationPieceId ? { relationPieceId } : {}), ...(Number.isFinite(anchorX) && Number.isFinite(anchorY) ? { anchorX: Math.max(0,Math.min(1,anchorX)), anchorY: Math.max(0,Math.min(1,anchorY)) } : {}), ...(model.data.argumentModelVersion === 2 ? { connectionId: JSON.stringify([String(entry.slotId), pieceId]) } : {}) };
  });
  if (!placedEvents.length) placedEvents = [...new Set(slots.map(slot => model.arguments.find(arg => arg.id === slot.slotId)!.eventId))].map((eventId,index) => ({ eventId, ...defaultEventPosition(index) }));
  const loosePieces: Snapshot["loosePieces"] = [];
  for (const entry of (raw?.loosePieces || []).filter(entry => knownPieces.has(String(entry.pieceId)))) {
    const pieceId = String(entry.pieceId);
    if (loosePieces.some(piece => piece.pieceId === pieceId)) continue;
    const fallback = safeLoosePosition(pieceId, placedEvents, loosePieces);
    loosePieces.push({ pieceId, left: String(entry.left || fallback.left), top: String(entry.top || fallback.top) });
  }
  for (const slot of slots) if (!loosePieces.some(piece => piece.pieceId === slot.pieceId)) loosePieces.push(safeLoosePosition(slot.pieceId, placedEvents, loosePieces, model.arguments.find(argument => argument.id === slot.slotId)?.eventId));
  const pendingLinks = (raw as Snapshot | null)?.pendingLinks;
  const normalized: Snapshot = retainConnectionEvidence({ version: model.data.argumentModelVersion === 2 ? 3 : 2, placedEvents, slots, loosePieces, ...(model.data.argumentModelVersion === 2 && raw?.evidence ? { evidence: structuredClone(raw.evidence) } : {}) });
  if (Array.isArray(pendingLinks) || links(normalized).size > 0) {
    normalized.pendingLinks = [...links({...normalized,pendingLinks}).values()].filter(link => !link.eventId);
    normalized.placedEvents = normalized.placedEvents.map(({eventId}) => ({eventId,left:"",top:""}));
  }
  return normalized;
}
export const signature = (snapshot: PuzzleProgress | null | undefined) => JSON.stringify([(snapshot as Snapshot)?.pendingLinks || [], snapshot?.placedEvents || [], snapshot?.slots || [], snapshot?.loosePieces || [], ...(snapshot?.evidence ? [snapshot.evidence] : [])]);
// A piece not yet on the board (neither floating nor embedded in a slot) needs a position
// as soon as it gets an arrow (connected mode), so the arrow has somewhere real to land.
function safeLoosePosition(pieceId: string, events: Snapshot["placedEvents"], pieces: Snapshot["loosePieces"], preferredEventId?: string) {
  const occupied = [
    ...events.map(event => ({ left: Number.parseFloat(event.left) || 0, top: Number.parseFloat(event.top) || 0, width: 390, height: 190 })),
    ...pieces.map(piece => ({ left: Number.parseFloat(piece.left) || 0, top: Number.parseFloat(piece.top) || 0, width: 210, height: 96 })),
  ];
  const clear = (left: number, top: number) => occupied.every(rect => {
    const gap = rect.width === 210 ? 172 : 32;
    return left + 210 + gap <= rect.left || rect.left + rect.width + gap <= left || top + 96 + gap <= rect.top || rect.top + rect.height + gap <= top;
  });
  const preferred = events.find(event => event.eventId === preferredEventId);
  if (preferred) {
    const origin = { left: Number.parseFloat(preferred.left) || 0, top: Number.parseFloat(preferred.top) || 0 };
    for (const [dx, dy] of [[0, 230], [238, 230], [-238, 230], [430, 0], [430, 132], [0, -132]] as const) {
      const left = Math.max(0, origin.left + dx), top = Math.max(0, origin.top + dy);
      if (left + 210 <= 2780 && top + 96 <= 2780 && clear(left, top)) return { pieceId, left: `${left}px`, top: `${top}px` };
    }
  }
  for (let row = 0; row < 18; row++) for (let column = 0; column < 11; column++) {
    const left = 120 + column * 238, top = 120 + row * 132;
    if (left + 210 <= 2780 && top + 96 <= 2780 && clear(left, top)) return { pieceId, left: `${left}px`, top: `${top}px` };
  }
  return { pieceId, left: "120px", top: `${120 + pieces.length * 132}px` };
}
export function place(model: PuzzleModel, snapshot: Snapshot, slotId: string, pieceId: string, connected = false, anchor?: { x: number; y: number }): Snapshot {
  const target = model.arguments.find(arg => arg.id === slotId);
  if (!target || !model.pieces.some(piece => piece.id === pieceId) || !snapshot.placedEvents.some(event => event.eventId === target.eventId)) return snapshot;
  // Node cards are single-use. Moving one to another target transfers it rather than
  // creating a second copy or leaving multiple arrows attached to it.
  const slots = snapshot.slots.filter(slot => slot.slotId !== slotId && slot.pieceId !== pieceId);
  const loosePieces = snapshot.loosePieces.some(piece => piece.pieceId === pieceId) ? snapshot.loosePieces : [...snapshot.loosePieces, safeLoosePosition(pieceId, snapshot.placedEvents, snapshot.loosePieces, target.eventId)];
  return retainConnectionEvidence({ ...snapshot, slots: [...slots, { slotId, pieceId, mode: "connected", ...(anchor ? { anchorX: Math.max(0,Math.min(1,anchor.x)), anchorY: Math.max(0,Math.min(1,anchor.y)) } : {}), ...(model.data.argumentModelVersion === 2 ? { connectionId: JSON.stringify([slotId, pieceId]) } : {}) }], loosePieces });
}
export function usePieceAsRelation(model: PuzzleModel, snapshot: Snapshot, slotId: string, pieceId: string): Snapshot {
  if (!model.edgePieces.some(piece => piece.id === pieceId)) return snapshot;
  const target = snapshot.slots.find(slot => slot.slotId === slotId);
  if (!target) return snapshot;
  // Do not clear other uses: edge pieces are intentionally infinite-use.
  const slots = snapshot.slots.map(slot => slot.slotId === slotId ? { ...slot, relationPieceId: pieceId } : slot);
  return retainConnectionEvidence({ ...snapshot, slots });
}
export function relabelConnection(model: PuzzleModel, snapshot: Snapshot, oldSlotId: string, newSlotId: string): Snapshot {
  const oldTarget = model.arguments.find(arg => arg.id === oldSlotId);
  const newTarget = model.arguments.find(arg => arg.id === newSlotId);
  if (!oldTarget || !newTarget || oldTarget.eventId !== newTarget.eventId || oldSlotId === newSlotId || snapshot.slots.some(slot => slot.slotId === newSlotId)) return snapshot;
  const old = snapshot.slots.find(slot => slot.slotId === oldSlotId);
  if (!old) return snapshot;
  const slots = snapshot.slots.map(slot => slot.slotId === oldSlotId ? { ...slot, slotId: newSlotId, ...(model.data.argumentModelVersion === 2 ? { connectionId: JSON.stringify([newSlotId, slot.pieceId]) } : {}) } : slot);
  return retainConnectionEvidence({ ...snapshot, slots });
}
// Drop a piece anywhere on the open board: park its free position, and if it was
// embedded directly in a slot (mode "placed"), that connection now floats too so the
// link survives the move instead of being severed by it.
export function parkPiece(model: PuzzleModel, snapshot: Snapshot, pieceId: string, left: string, top: string): Snapshot {
  if (!model.pieces.some(piece => piece.id === pieceId)) return snapshot;
  const loosePieces = [...snapshot.loosePieces.filter(piece => piece.pieceId !== pieceId), { pieceId, left, top }];
  const slots = snapshot.slots.map(slot => (slot.pieceId === pieceId && slot.mode === "placed" ? { ...slot, mode: "connected" as const } : slot));
  return retainConnectionEvidence({ ...snapshot, slots, loosePieces });
}
// Returning a node also releases the events on its incident connections.
export function removePiece(snapshot: Snapshot, pieceId: string, fromSlot: string | null): Snapshot {
  for (const [key, link] of links(snapshot)) {
    if (link.a === pieceId || link.b === pieceId) snapshot = disconnect(snapshot,key);
  }
  return retainConnectionEvidence({ ...snapshot, slots: snapshot.slots.filter(slot => slot.pieceId !== pieceId), loosePieces: snapshot.loosePieces.filter(piece => piece.pieceId !== pieceId) });
}
export function buildProposal(model: PuzzleModel, snapshot: Snapshot) {
  const real = new Map(model.arguments.map(arg => [arg.id, arg])); const pieces = new Map(model.pieces.map(arg => [arg.id, arg])); const edgePieces = new Map(model.edgePieces.map(piece => [piece.id, piece]));
  const visibleArgs = snapshot.placedEvents.flatMap(event => model.arguments.filter(arg => arg.eventId === event.eventId));
  const changes: { action: "add"; edge: { source: string; target: string; label: string } }[] = [];
  const boardEdges: Record<string, unknown>[] = []; const skipped: Record<string, unknown>[] = []; let filledCount = 0;
  for (const target of visibleArgs) {
    const slot = snapshot.slots.find(entry => entry.slotId === target.id); const piece = slot ? pieces.get(slot.pieceId) : undefined;
    if (!piece) { skipped.push({ slot: target.id, reason: "empty" }); continue; }
    filledCount++;
    if (!real.has(piece.id) && !piece.semantic) { skipped.push({ slot: target.id, placedArgumentId: piece.id, placedLabel: piece.value, reason: "not a graph node" }); continue; }
    const relationPiece = slot?.relationPieceId ? edgePieces.get(slot.relationPieceId) : undefined;
    const edge = { source: `${target.eventId}:action`, target: piece.id, label: relationPiece?.value || relation(target.role) };
    changes.push({ action: "add", edge });
    boardEdges.push({ expectedSlotId: target.id, expectedRole: target.role, expectedValue: target.value, placedArgumentId: piece.id, placedRole: piece.role, placedValue: piece.value, edge });
  }
  const events = model.data.events.map(event => ({ id: event.id, order: event.order, trigger: event.trigger, description: event.source_text || event.description || "", sceneLabel: `Scene ${Number(event.scene_index ?? event.order ?? 0)+1}`, slots: model.arguments.filter(arg => arg.eventId === event.id).map(arg => {
    const slot = snapshot.placedEvents.some(e => e.eventId === event.id) ? snapshot.slots.find(entry => entry.slotId === arg.id) : undefined;
    const piece: Argument | undefined = slot ? pieces.get(slot.pieceId) : undefined;
    const relationPiece = slot?.relationPieceId ? edgePieces.get(slot.relationPieceId) : undefined;
    return { slotId: arg.id, role: arg.role, label: arg.label, relation: relationPiece?.value || relation(arg.role), relationPieceId: relationPiece?.id || "", placedArgumentId: piece?.id || "", placedRole: piece?.role || "", placedValue: piece?.value || "", mode: slot?.mode || "placed", filled: Boolean(piece), graphNode: Boolean(piece && (real.has(piece.id) || piece.semantic)) };
  }) }));
  const loose = snapshot.loosePieces.map(entry => pieces.get(entry.pieceId)).filter((piece): piece is Argument => Boolean(piece));
  const unplacedPieces = [...loose, ...model.pieces.filter(piece => !snapshot.loosePieces.some(entry => entry.pieceId === piece.id))].filter(piece => !snapshot.slots.some(slot => slot.pieceId === piece.id)).map(piece => ({ argumentId: piece.id, role: piece.role, value: piece.value }));
  return { changes, boardEdges, skipped, puzzle: { version: 1, events, unplacedPieces, filledCount, totalSlots: visibleArgs.length }, filledCount, placedCount: boardEdges.length, totalSlots: visibleArgs.length };
}
