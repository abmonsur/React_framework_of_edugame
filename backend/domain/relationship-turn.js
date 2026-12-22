"use strict";

const pairKey = ids => JSON.stringify([...ids].sort());
const eventOf = slot => slot.slotId.slice(0,slot.slotId.lastIndexOf(":"));

function groups(slots) {
  const result = new Map();
  for (const slot of slots) {
    const id = eventOf(slot);
    if (!result.has(id)) result.set(id,[]);
    result.get(id).push(slot);
  }
  return result;
}

// Compare committed relationships, never just the number of slots or cards.
// A revision keeps the event or the unordered endpoints. An empty holder
// remains a draft, including when its event has just been returned to the tray.
function validateTurn(previous, next, fail, {correction=false, removeEventId}={}) {
  const before = groups(previous?.slots || []), after = groups(next.slots);
  const nodes = new Set(next.loosePieces.map(p=>p.pieceId));
  const placed = new Set(next.placedEvents.map(e=>e.eventId));
  const previousEvents = new Set(previous?.placedEvents?.map(e=>e.eventId));
  const signature = slots => JSON.stringify(slots.map(s=>[s.slotId,s.pieceId]).sort());
  const pair = slots => pairKey(slots.map(s=>s.pieceId));
  const removed = [...before.keys()].filter(id=>!after.has(id));
  const changed = [...after.keys()].filter(id=>signature(after.get(id))!==signature(before.get(id)||[]));
  const invalid = () => fail(400,"Complete one connection per turn. Keep other relationships unchanged.");
  if (changed.length>1 || removed.length>1) invalid();
  if (removeEventId !== undefined) {
    if (changed.length || removed.length!==1 || removed[0]!==removeEventId) invalid();
    const endpoints = new Set(before.get(removeEventId).map(s=>s.pieceId));
    if (endpoints.size!==2 || before.get(removeEventId).length!==2) invalid();
    const dropped = previous.loosePieces.filter(p=>!nodes.has(p.pieceId));
    if (dropped.length>1 || dropped.some(p=>!endpoints.has(p.pieceId))) invalid();
  } else {
    if (changed.length!==1 || (!correction && (removed.length || before.has(changed[0])))) invalid();
    const id = changed[0], slots = after.get(id);
    if (slots.length!==2 || new Set(slots.map(s=>s.slotId)).size!==2 ||
        slots[0].pieceId===slots[1].pieceId || !placed.has(id)) invalid();
    if (removed.length && (before.has(id) || pair(before.get(removed[0]))!==pair(slots))) invalid();
    if (before.has(id) && pair(before.get(id))===pair(slots)) invalid();
    for (const [other,group] of after) if (other!==id && pair(group)===pair(slots)) invalid();
  }
  if (next.slots.some(s=>!nodes.has(s.pieceId) || !placed.has(eventOf(s))) || nodes.size!==next.loosePieces.length ||
      placed.size!==next.placedEvents.length || [...placed].some(id=>!after.has(id) && (!previousEvents.has(id) || before.has(id)))) invalid();
  const pending = new Set((previous?.pendingLinks || []).map(p=>pairKey([p.a,p.b])));
  for (const {a,b} of next.pendingLinks || []) {
    if (!pending.has(pairKey([a,b])) || (removed.length && pair(before.get(removed[0]))===pairKey([a,b]))) invalid();
  }
  return after;
}

module.exports = {validateTurn,eventOf};
