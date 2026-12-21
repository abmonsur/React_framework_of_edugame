import { links, segment } from "./links";
import { eventDiameter } from "./eventSize";
import { relativePoint, relativeRect, type Point, type Rect } from "./geometry";
import { parkPiece, removePiece } from "./model";
import { TRAY, type Commit, type Gesture } from "./usePuzzlePointer";
import type { PuzzleModel, Snapshot } from "./types";

export const MIN_PIECE_GAP = eventDiameter + 40;
const SEARCH_STEP = MIN_PIECE_GAP / 4;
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

/** Find the nearest in-bounds position that preserves room for the event image and text. */
export function spacedPiecePosition(desired: Point, size: Size, occupied: Rect[], bounds: Size, gap = MIN_PIECE_GAP,
  fitsEvents: (point: Point) => boolean = () => true): Point {
  const position = (x: number, y: number) => ({ x: clamp(Math.round(x), bounds.width - size.width), y: clamp(Math.round(y), bounds.height - size.height) });
  const start = position(desired.x, desired.y);
  if (hasPieceSpacing(start, size, occupied, gap) && fitsEvents(start)) return start;
  const seen = new Set<string>();
  const rings = Math.ceil(Math.max(bounds.width, bounds.height) / SEARCH_STEP);
  for (let ring = 1; ring <= rings; ring++) {
    for (let x = -ring; x <= ring; x++) for (let y = -ring; y <= ring; y++) {
      if (Math.max(Math.abs(x), Math.abs(y)) !== ring) continue;
      const candidate = position(desired.x + x * SEARCH_STEP, desired.y + y * SEARCH_STEP);
      const key = `${candidate.x}:${candidate.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (hasPieceSpacing(candidate, size, occupied, gap) && fitsEvents(candidate)) return candidate;
    }
  }
  return start;
}

// Resolve a finished piece drag. A piece already on the board keeps its grab offset so
// it lands where it was being dragged; a card from the Node Pieces tray lands where its
// DragPreview chip was showing (12px below-right of the pointer).
export function dropPiece(model: PuzzleModel, snapshot: Snapshot, gesture: Commit, board: HTMLElement | null | undefined, zoom: number): Snapshot {
  if (gesture.over === TRAY) return gesture.fromBoard ? removePiece(snapshot, gesture.id, gesture.fromSlot ?? null) : snapshot;
  if (!board || gesture.over === null) return snapshot;
  const x = gesture.fromBoard ? (gesture.originX ?? gesture.x) + gesture.x - (gesture.startX ?? gesture.x) : gesture.x + 12;
  const y = gesture.fromBoard ? (gesture.originY ?? gesture.y) + gesture.y - (gesture.startY ?? gesture.y) : gesture.y + 12;
  const boardRect = board.getBoundingClientRect();
  const desired = relativePoint(x, y, boardRect, zoom);
  const cards = [...board.querySelectorAll<HTMLElement>(".argument-piece")];
  const moving = cards.find(card => card.dataset.argumentId === gesture.id && card.classList.contains("board-piece"));
  const size = moving ? { width: moving.getBoundingClientRect().width / zoom, height: moving.getBoundingClientRect().height / zoom } : { width: 210, height: 96 };
  const occupied = [...cards.filter(card => card.dataset.argumentId !== gesture.id)].map(element => relativeRect(element.getBoundingClientRect(), boardRect, zoom));
  const bounds = { width: board.offsetWidth || boardRect.width / zoom, height: board.offsetHeight || boardRect.height / zoom };
  // Recompute incident midpoints for each candidate, leaving other holders fixed.
  const pairs = [...links(snapshot).values()];
  const nodes = new Map(snapshot.loosePieces.map(p => [p.pieceId,
    {left:parseFloat(p.left), top:parseFloat(p.top), width:210, height:96}]));
  const radius = eventDiameter / 2;
  const fitsEvents = ({x,y}: Point) => {
    const candidate = {left:x, top:y, ...size};
    nodes.set(gesture.id, candidate);
    const centers: (Point & {moving:boolean})[] = [];
    for (const {a,b} of pairs) {
      const mid = segment(nodes.get(a)!, nodes.get(b)!)?.mid;
      if (!mid) continue;
      const moving = a === gesture.id || b === gesture.id;
      const cards = moving ? occupied : [candidate];
      if (cards.some(r => Math.hypot(
        Math.max(r.left-mid.left, mid.left-r.left-r.width, 0),
        Math.max(r.top-mid.top, mid.top-r.top-r.height, 0)) < radius+6)) return false;
      if (centers.some(c => (moving || c.moving) && Math.hypot(c.x-mid.left,c.y-mid.top) < eventDiameter+6)) return false;
      centers.push({x:mid.left,y:mid.top,moving});
    }
    return true;
  };
  const point = spacedPiecePosition(desired, size, occupied, bounds, MIN_PIECE_GAP, fitsEvents);
  return parkPiece(model, snapshot, gesture.id, `${Math.max(0, Math.round(point.x))}px`, `${Math.max(0, Math.round(point.y))}px`);
}
// Board-local translation for the one board card being dragged (a loose card, or the copy
// embedded in `slotId`), so it — and the arrows measured from it — follow the pointer.
export function dragOffset(gesture: Gesture | null, pieceId: string, slotId: string | null, zoom: number) {
  if (!gesture || gesture.kind !== "piece" || !gesture.moved || !gesture.fromBoard || gesture.id !== pieceId || gesture.fromSlot !== slotId) return undefined;
  return { x: (gesture.x - gesture.startX) / zoom, y: (gesture.y - gesture.startY) / zoom };
}
// Re-measure arrows while a board card moves, not just when the snapshot changes.
export const dragKey = (gesture: Gesture | null) => gesture?.moved && (gesture.kind === "event" || gesture.kind === "piece" && gesture.fromBoard) ? `${gesture.kind}:${gesture.x},${gesture.y}` : "";
