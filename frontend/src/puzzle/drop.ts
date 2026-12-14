import { relativePoint, relativeRect, type Point, type Rect } from "./geometry";
import { moveEvent, parkPiece, place, removePiece, usePieceAsRelation } from "./model";
import { EDGE, TRAY, type Commit, type Gesture } from "./usePuzzlePointer";
import type { PuzzleModel, Snapshot } from "./types";

export const MIN_PIECE_GAP = 88;
const SEARCH_STEP = MIN_PIECE_GAP / 2;
type Size = { width: number; height: number };

function clamp(value: number, maximum: number) { return Math.max(0, Math.min(value, Math.max(0, maximum))); }

/** True when a card has a label-sized clear corridor from every other board card. */
export function hasPieceSpacing(point: Point, size: Size, occupied: Rect[], gap = MIN_PIECE_GAP) {
  return occupied.every(rect =>
    point.x + size.width + gap <= rect.left ||
    rect.left + rect.width + gap <= point.x ||
    point.y + size.height + gap <= rect.top ||
    rect.top + rect.height + gap <= point.y,
  );
}

/** Find the nearest in-bounds position that preserves room for an arrow label. */
export function spacedPiecePosition(desired: Point, size: Size, occupied: Rect[], bounds: Size, gap = MIN_PIECE_GAP): Point {
  const position = (x: number, y: number) => ({ x: clamp(Math.round(x), bounds.width - size.width), y: clamp(Math.round(y), bounds.height - size.height) });
  const start = position(desired.x, desired.y);
  if (hasPieceSpacing(start, size, occupied, gap)) return start;
  const seen = new Set<string>();
  const rings = Math.ceil(Math.max(bounds.width, bounds.height) / SEARCH_STEP);
  for (let ring = 1; ring <= rings; ring++) {
    for (let x = -ring; x <= ring; x++) for (let y = -ring; y <= ring; y++) {
      if (Math.max(Math.abs(x), Math.abs(y)) !== ring) continue;
      const candidate = position(desired.x + x * SEARCH_STEP, desired.y + y * SEARCH_STEP);
      const key = `${candidate.x}:${candidate.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (hasPieceSpacing(candidate, size, occupied, gap)) return candidate;
    }
  }
  return start;
}

// Resolve a finished piece drag. A piece already on the board keeps its grab offset so
// it lands where it was being dragged; a card from the Node Pieces tray lands where its
// DragPreview chip was showing (12px below-right of the pointer).
export function dropPiece(model: PuzzleModel, snapshot: Snapshot, gesture: Commit, board: HTMLElement | null | undefined, zoom: number): Snapshot {
  if (gesture.over === TRAY) return gesture.fromBoard ? removePiece(snapshot, gesture.id, gesture.fromSlot ?? null) : snapshot;
  if (gesture.over?.startsWith(EDGE)) return usePieceAsRelation(model, snapshot, gesture.over.slice(EDGE.length), gesture.id);
  if (gesture.over) return place(model, snapshot, gesture.over, gesture.id);
  if (!board) return snapshot;
  const x = gesture.fromBoard ? (gesture.originX ?? gesture.x) + gesture.x - (gesture.startX ?? gesture.x) : gesture.x + 12;
  const y = gesture.fromBoard ? (gesture.originY ?? gesture.y) + gesture.y - (gesture.startY ?? gesture.y) : gesture.y + 12;
  const boardRect = board.getBoundingClientRect();
  const desired = relativePoint(x, y, boardRect, zoom);
  const cards = [...board.querySelectorAll<HTMLElement>(".argument-piece")];
  const events = [...board.querySelectorAll<HTMLElement>(".free-graph-event")];
  const moving = cards.find(card => card.dataset.argumentId === gesture.id && card.classList.contains("board-piece"));
  const size = moving ? { width: moving.getBoundingClientRect().width / zoom, height: moving.getBoundingClientRect().height / zoom } : { width: 210, height: 96 };
  const occupied = [...cards.filter(card => card.dataset.argumentId !== gesture.id), ...events].map(element => relativeRect(element.getBoundingClientRect(), boardRect, zoom));
  const bounds = { width: board.offsetWidth || boardRect.width / zoom, height: board.offsetHeight || boardRect.height / zoom };
  const point = spacedPiecePosition(desired, size, occupied, bounds);
  return parkPiece(model, snapshot, gesture.id, `${Math.max(0, Math.round(point.x))}px`, `${Math.max(0, Math.round(point.y))}px`);
}
export function dropEvent(snapshot: Snapshot, gesture: Commit, board: HTMLElement | null | undefined, zoom: number): Snapshot {
  if (!board || gesture.over === null) return snapshot;
  const boardRect = board.getBoundingClientRect();
  const point = relativePoint((gesture.originX ?? gesture.x) + gesture.x - (gesture.startX ?? gesture.x), (gesture.originY ?? gesture.y) + gesture.y - (gesture.startY ?? gesture.y), boardRect, zoom);
  const events = [...board.querySelectorAll<HTMLElement>(".free-graph-event")];
  const event = gesture.fromBoard ? events.find(item => item.dataset.eventPiece === gesture.id) : null;
  const width = event ? event.getBoundingClientRect().width / zoom : 390;
  const height = event ? event.getBoundingClientRect().height / zoom : 190;
  const occupied = [...events.filter(item => item.dataset.eventPiece !== gesture.id), ...board.querySelectorAll<HTMLElement>(".argument-piece.board-piece")].map(element => relativeRect(element.getBoundingClientRect(), boardRect, zoom));
  const placed = spacedPiecePosition(point, { width, height }, occupied, { width: board.offsetWidth || boardRect.width / zoom, height: board.offsetHeight || boardRect.height / zoom }, 28);
  const position = { left: `${placed.x}px`, top: `${placed.y}px` };
  return gesture.fromBoard || snapshot.placedEvents.some(item => item.eventId === gesture.id)
    ? moveEvent(snapshot, gesture.id, position.left, position.top)
    : { ...snapshot, placedEvents: [...snapshot.placedEvents, { eventId: gesture.id, ...position }] };
}
// Board-local translation for the one board card being dragged (a loose card, or the copy
// embedded in `slotId`), so it — and the arrows measured from it — follow the pointer.
export function dragOffset(gesture: Gesture | null, pieceId: string, slotId: string | null, zoom: number) {
  if (!gesture || gesture.kind !== "piece" || !gesture.moved || !gesture.fromBoard || gesture.id !== pieceId || gesture.fromSlot !== slotId) return undefined;
  return { x: (gesture.x - gesture.startX) / zoom, y: (gesture.y - gesture.startY) / zoom };
}
export function eventDragOffset(gesture: Gesture | null, eventId: string, zoom: number) {
  if (!gesture || gesture.kind !== "event" || !gesture.moved || gesture.id !== eventId) return undefined;
  return { x: (gesture.x - gesture.startX) / zoom, y: (gesture.y - gesture.startY) / zoom };
}
// Re-measure arrows while a board card moves, not just when the snapshot changes.
export const dragKey = (gesture: Gesture | null) => gesture?.moved && (gesture.kind === "event" || gesture.kind === "piece" && gesture.fromBoard) ? `${gesture.kind}:${gesture.x},${gesture.y}` : "";
