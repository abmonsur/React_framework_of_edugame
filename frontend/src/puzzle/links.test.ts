import { expect, it } from "vitest";
import { assignEvent, connect, disconnect, keyOf, links, segment } from "./links";
import { describePuzzle, emptySnapshot, normalizeSnapshot, parkPiece, removePiece, buildProposal } from "./model";
import { dragOffset, dropPiece } from "./drop";

const model = describePuzzle({events:["eat","wash"].map((id,order) => ({id,trigger:id,order,scene_index:order,agent:["Ana"],patient:["apple"]}))});
const a = "eat:agent", b = "eat:patient", c = "wash:patient";
const board = [a,b,c].reduce((s,id,i) => parkPiece(model,s,id,i*500+"px","80px"),emptySnapshot());
const key = keyOf({a,b});

it("round trips empty links and rejects reverse duplicates, self links and absent nodes", () => {
  const saved = normalizeSnapshot(model,JSON.parse(JSON.stringify(connect(board,a,b))));
  expect(links(saved).size).toBe(1);
  for (const [x,y] of [[b,a],[a,a],[a,"missing"]]) expect(connect(saved,x,y)).toBe(saved);
  expect(assignEvent(model,saved,"","eat")).toBe(saved);
});

it("replaces an event, shares nodes, and releases only affected assignments", () => {
  const first = assignEvent(model,connect(board,a,b),key,"eat");
  const second = assignEvent(model,first,key,"wash");
  expect(second.placedEvents.map(e => e.eventId)).toEqual(["wash"]);
  const next = connect(second,a,c);
  const other = keyOf({a,b:c});
  expect(assignEvent(model,next,other,"wash")).toBe(next);
  const saved = normalizeSnapshot(model,assignEvent(model,next,other,"eat"));
  expect(links(saved).size).toBe(2);
  expect(buildProposal(model,saved).boardEdges).toHaveLength(4);
  expect(disconnect(saved,key).slots).toHaveLength(2);
  expect(removePiece(saved,a,null).slots).toEqual([]);
  expect(links(removePiece(saved,a,null)).size).toBe(0);
});

it("clips horizontal, vertical and diagonal lines to card borders and centers the event", () => {
  const r = {left:0,top:0,width:200,height:100};
  expect(segment(r,{...r,left:500})?.line).toEqual({x1:200,y1:50,x2:500,y2:50});
  expect(segment(r,{...r,top:400})?.line).toEqual({x1:100,y1:100,x2:100,y2:400});
  expect(segment(r,{...r,left:400,top:400})).toEqual({line:{x1:150,y1:100,x2:450,y2:400},mid:{left:300,top:250}});
  expect(segment(r,r)).toBeNull();
});

it("uses board units while placing and moving a node at non-default zoom", () => {
  const el = document.createElement("div");
  el.getBoundingClientRect = () => new DOMRect(20,30,1400,1400);
  const gesture = {kind:"piece" as const,id:a,over:"",x:108,y:118,startX:58,startY:18,originX:70,originY:80,pointerId:1,moved:true,fromSlot:null,fromBoard:false};
  const placed = dropPiece(model,emptySnapshot(),gesture,el,.5);
  expect(placed.loosePieces[0]).toMatchObject({left:"200px",top:"200px"});
  expect(dragOffset({...gesture,fromBoard:true},a,null,.5)).toEqual({x:100,y:200});
  expect(dropPiece(model,placed,{...gesture,fromBoard:true},el,.5).loosePieces[0]).toMatchObject({left:"200px",top:"300px"});
});

it("restores two-ended legacy saves without inventing links for incomplete events", () => {
  const restored = normalizeSnapshot(model,{version:2,placedEvents:[],loosePieces:[],slots:[
    {slotId:a,pieceId:a},{slotId:b,pieceId:b},{slotId:c,pieceId:c},
  ]});
  expect(links(restored).get(key)?.eventId).toBe("eat");
  expect(links(restored).size).toBe(1);
  expect(restored.slots).toHaveLength(3);
  expect(restored.loosePieces).toHaveLength(3);
});

it("keeps a dropped node clear of an unrelated midpoint at half zoom", () => {
  const el = document.createElement("div");
  el.getBoundingClientRect = () => new DOMRect(0,0,1400,1400);
  const before = connect(board,a,c);
  const after = dropPiece(model,before,{kind:"piece",id:b,over:"",x:238,y:28,
    fromBoard:false,fromSlot:null},el,.5);
  const placed = after.loosePieces.find(p => p.pieceId===b)!;
  expect(Math.hypot(parseFloat(placed.left)-500,parseFloat(placed.top)-80)).toBeGreaterThan(90);
});
