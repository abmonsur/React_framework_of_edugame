import { eventOf, keyOf, links } from "../puzzle/links";
import type { Snapshot } from "../puzzle/types";

function assignments(board: Snapshot) {
  const groups = new Map<string,string[]>();
  for (const slot of board.slots) {
    const id = eventOf(slot);
    if (!groups.has(id)) groups.set(id,[]);
    groups.get(id)!.push(slot.pieceId);
  }
  return new Map([...groups].map(([id,ids])=>[id,JSON.stringify(ids.sort())]));
}

// Compare with the accepted board so an edit can span gestures and reloads.
export function relationshipTurn(base: Snapshot, draft: Snapshot, correcting: boolean) {
  const before = assignments(base), after = assignments(draft);
  const removed = [...before].filter(([id,pair])=>after.get(id)!==pair);
  const added = [...after].filter(([id,pair])=>before.get(id)!==pair);
  const pending = new Set(base.pendingLinks?.map(keyOf));
  const holders = draft.pendingLinks?.filter(link=>!pending.has(keyOf(link))) || [];
  if (removed.length>1 || added.length>1 || holders.length>1)
    return "invalid";
  const old = removed[0], next = added[0];
  if (next) {
    if (holders.length || (old && (!correcting || (old[0]!==next[0] && old[1]!==next[1])))) return "invalid";
    return "complete";
  }
  if (old) {
    if (!holders.length) return {removeEventId:old[0]};
    if (!correcting || keyOf(holders[0])!==old[1]) return "invalid";
  }
  return "draft";
}

// Cancelling a replacement restores the accepted event on that pair.
// Cancelling a brand-new holder simply removes the draft line.
export function cancelHolder(base: Snapshot, draft: Snapshot, key: string) {
  const eventId = links(base).get(key)?.eventId;
  const pendingLinks = draft.pendingLinks?.filter(pair=>keyOf(pair)!==key);
  if (!eventId) return {...draft,pendingLinks};
  return {...draft,pendingLinks,
    slots:[...draft.slots,...base.slots.filter(s=>eventOf(s)===eventId)],
    placedEvents:[...draft.placedEvents,...base.placedEvents.filter(e=>e.eventId===eventId)],
  };
}
