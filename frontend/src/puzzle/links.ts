import type { Snapshot, PuzzleModel, Slot } from "./types";
import type { Rect } from "./geometry";

export type Link = { a: string; b: string; eventId?: string };
export const keyOf = ({a,b}: Link) => JSON.stringify([a,b].sort());
export const eventOf = (slot: Slot) => slot.slotId.slice(0,slot.slotId.lastIndexOf(":"));

// Slots remain the scoring/evidence contract. Only empty pairs need additional storage.
export function links(snapshot: Snapshot) {
  const result = new Map<string,Link>();
  const groups = new Map<string,string[]>();
  for (const slot of snapshot.slots) {
    const id = eventOf(slot);
    const group = groups.get(id) || [];
    group.push(slot.pieceId);
    groups.set(id,group);
  }
  const nodes = new Set(snapshot.loosePieces.map(piece => piece.pieceId));
  function add(link: Link) {
    const key = keyOf(link);
    if (link.a !== link.b && nodes.has(link.a) && nodes.has(link.b) && !result.has(key)) result.set(key,link);
  }
  for (const [eventId,ids] of groups) if (ids.length === 2) add({a:ids[0],b:ids[1],eventId});
  for (const {a,b} of snapshot.pendingLinks || []) add({a,b});
  return result;
}

export function connect(snapshot: Snapshot, a: string, b: string): Snapshot {
  if (a === b || ![a,b].every(id => snapshot.loosePieces.some(p => p.pieceId === id)) || links(snapshot).has(keyOf({a,b}))) return snapshot;
  return {...snapshot, pendingLinks:[...snapshot.pendingLinks || [],{a,b}]};
}

export function release(snapshot: Snapshot, eventId: string): Snapshot {
  return {...snapshot, pendingLinks:snapshot.pendingLinks || [], slots:snapshot.slots.filter(s => eventOf(s) !== eventId),
    placedEvents:snapshot.placedEvents.filter(e => e.eventId !== eventId)};
}

export function disconnect(snapshot: Snapshot, key: string): Snapshot {
  const link = links(snapshot).get(key);
  if (!link) return snapshot;
  return link.eventId ? release(snapshot,link.eventId) :
    {...snapshot,pendingLinks:snapshot.pendingLinks?.filter(pair => keyOf(pair) !== key)};
}

export function assignEvent(model: PuzzleModel, snapshot: Snapshot, key: string, eventId: string): Snapshot {
  const link = links(snapshot).get(key);
  if (!link || snapshot.slots.some(s => eventOf(s) === eventId)) return snapshot;
  const available = model.arguments.filter(arg => arg.eventId === eventId);
  if (available.length < 2) return snapshot;
  const next = release(disconnect(snapshot,key),eventId);
  // Prefer the piece category. Uncategorized semantic pieces use selection order.
  const slots = [link.a,link.b].map(pieceId => {
    const piece = model.pieces.find(p => p.id === pieceId);
    const categories = new Set(piece?.occurrences?.map(o => o.role));
    const role = categories.size === 1 ? [...categories][0] : piece?.role;
    const index = available.findIndex(arg => arg.role === role);
    const slotId = available.splice(Math.max(0,index),1)[0].id;
    return {slotId,pieceId,mode:"connected" as const,connectionId:JSON.stringify([slotId,pieceId])};
  });
  return {...next,slots:[...next.slots,...slots],placedEvents:[...next.placedEvents,{eventId,left:"",top:""}]};
}

export function segment(a: Rect,b: Rect) {
  const center = (r: Rect) => ({x:r.left+r.width/2,y:r.top+r.height/2});
  const p = center(a), q = center(b);
  const dx = q.x-p.x, dy = q.y-p.y;
  const scale = (r: Rect) => 0.5 / Math.max(Math.abs(dx)/r.width,Math.abs(dy)/r.height);
  const s = scale(a), t = scale(b);
  if (s+t >= 1) return null;
  const x1 = p.x+s*dx, y1 = p.y+s*dy, x2 = q.x-t*dx, y2 = q.y-t*dy;
  return {line:{x1,y1,x2,y2},mid:{left:(x1+x2)/2,top:(y1+y2)/2}};
}
