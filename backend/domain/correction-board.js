"use strict";

const { randomUUID } = require("node:crypto");
const roles = ["agent","patient","location","time"];
const {validateTurn,eventOf} = require("./relationship-turn");

// Keep the catalogue separate from the scored projection. In particular, a
// legacy piece ID contains its solution event, and occurrences encode the key.
function create(game, progress) {
  const puzzle = game.puzzleData;
  const generic = !puzzle?.events?.length;
  const semantic = puzzle?.argumentModelVersion === 2;
  const actions = new Set(game.nodes.map(n=>n.id));
  const events = generic
    ? game.sharedEdges.map((edge,order)=>({id:"link-"+order,order,trigger:edge.label}))
    : puzzle.events.filter(e=>actions.has(e.id+":action")).map(({id,order,trigger,scene_index})=>({id,order,trigger,scene_index}));
  if (generic) {
    progress = {version:2, pendingLinks:[], loosePieces:[], slots:[], placedEvents:[]};
    game.sharedEdges.forEach(({source,target},i)=>{
      const eventId = events[i].id;
      progress.placedEvents.push({eventId});
      progress.slots.push({slotId:eventId+":agent",pieceId:source},{slotId:eventId+":patient",pieceId:target});
    });
    game.nodes.forEach((node,i)=>progress.loosePieces.push({pieceId:node.id,
      left:node.left || (100+i%4*520)+"px", top:node.top || (100+Math.floor(i/4)*400)+"px"}));
  }
  const pieces = new Map();
  function add(id,value,role) {
    if (!pieces.has(id)) pieces.set(id,{id:semantic || generic ? id : randomUUID(),value,role});
  }
  if (semantic) {
    for (const piece of puzzle.semanticArguments) {
      const categories = new Set(piece.occurrences.map(o=>o.role));
      add(piece.id,piece.value,categories.size===1 ? [...categories][0] : "argument");
    }
  } else {
    for (const node of game.nodes) {
      if (generic || roles.includes(node.type)) add(node.id,node.label,node.type);
    }
  }
  const nodes = new Map(game.nodes.map(n=>[n.id,n.label]));
  const publicId = id => {
    if (!pieces.has(id)) add(id,nodes.get(id) || "Not specified","argument");
    return pieces.get(id).id;
  };
  for (const item of [...progress.slots,...progress.loosePieces]) item.pieceId=publicId(item.pieceId);
  for (const pair of progress.pendingLinks || []) {
    pair.a=publicId(pair.a);
    pair.b=publicId(pair.b);
  }
  progress.pendingLinks ||= [];
  return {generic,events,pieces:[...pieces].map(([original,piece])=>({original,...piece})),
    progress, sharedEdges:structuredClone(game.sharedEdges), moves:0};
}

function view(game) {
  const board = game.correctionBoard;
  const scenes = (game.puzzleData?.scenes || []).map(({order,image_url,image_path,image_data_url})=>
    ({order,image_url,image_path,image_data_url}));
  return {generic:board.generic, progress:board.progress, moves:board.moves,
    puzzleData:{story:game.puzzleData?.story, events:board.events, scenes,
      boardPieces:board.pieces.map(({id,value,role})=>({id,value,role})).sort((a,b)=>a.value.localeCompare(b.value))}};
}

function apply(board, progress, names, {fail, edgeForSlot, edgeIdentity, nextId, removeEventId}) {
  const original = new Map(board.pieces.map(p=>[p.id,p.original]));
  const events = new Map(board.events.map(e=>[e.id,e]));
  if (board.generic && Array.isArray(names)) {
    for (const name of names) {
      const {id,trigger} = name || {};
      if (events.has(id)) continue;
      if (typeof id!=="string" || !/^custom-[a-z0-9-]{1,64}$/.test(id) || typeof trigger!=="string" || !trigger.trim() || trigger.length>120)
        fail(400,"Invalid event name.");
      if (progress.slots.some(s=>eventOf(s)===id)) events.set(id,{id,trigger:trigger.trim(),order:events.size});
    }
  }
  const placed = new Set(progress.placedEvents.map(e=>e.eventId));
  const loose = new Set(progress.loosePieces.map(p=>p.pieceId));
  if (loose.size!==progress.loosePieces.length || placed.size!==progress.placedEvents.length)
    fail(400,"Duplicate board piece.");
  if ([...loose].some(id=>!original.has(id)) || [...placed].some(id=>!events.has(id)))
    fail(400,"Unknown board piece.");
  const seen = new Set();
  for (const slot of progress.slots) {
    if (!placed.has(eventOf(slot)) || !loose.has(slot.pieceId) || seen.has(slot.slotId) ||
        !roles.includes(slot.slotId.slice(slot.slotId.lastIndexOf(":")+1))) fail(400,"Invalid connection.");
    seen.add(slot.slotId);
  }
  const after = validateTurn(board.progress,progress,fail,{correction:true,removeEventId});
  const raw = slot=>({...slot,pieceId:original.get(slot.pieceId)});
  const edges = [];
  if (board.generic) {
    for (const [id,slots] of after) {
      // A reordered request must not reverse any untouched generic edge.
      const [a,b]=slots.map(raw).sort((a,b)=>a.slotId.localeCompare(b.slotId));
      edges.push({source:a.pieceId,target:b.pieceId,label:events.get(id).trigger});
    }
  } else {
    // Apply only actual slot edits. Moving a node must never change grading
    // or recreate assignments omitted from an older submitted graph.
    const previous = new Set(board.progress.slots.map(s=>edgeIdentity(edgeForSlot(raw(s)))));
    const next = progress.slots.map(s=>edgeForSlot(raw(s)));
    const retained = new Set(next.map(edgeIdentity));
    edges.push(...board.sharedEdges.filter(e=>!previous.has(edgeIdentity(e)) || retained.has(edgeIdentity(e))));
    const existingKeys = new Set(edges.map(edgeIdentity));
    edges.push(...next.filter(e=>!previous.has(edgeIdentity(e)) && !existingKeys.has(edgeIdentity(e))));
  }
  const existing = new Map(board.sharedEdges.map(e=>[edgeIdentity(e),e]));
  board.sharedEdges=edges.map(e=>existing.get(edgeIdentity(e)) || {...e,id:nextId()});
  board.progress=progress;
  board.events=[...events.values()];
  board.moves++;
}
module.exports={create,view,apply};
