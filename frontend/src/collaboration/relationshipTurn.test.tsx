import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { assignEvent, connect, disconnect, keyOf, release } from "../puzzle/links";
import { describePuzzle, emptySnapshot, parkPiece, removePiece } from "../puzzle/model";
import { StoryLinks } from "../puzzle/StoryLinks";
import { cancelHolder, relationshipTurn } from "./relationshipTurn";

const model = describePuzzle({events:["eat","wash","pick"].map((id,order)=>({
  id,trigger:id,order,scene_index:order,agent:["Ana"],patient:["apple"],
}))});
const a="eat:agent", b="eat:patient", c="wash:patient";
const nodes = [a,b,c].reduce((s,id,i)=>parkPiece(model,s,id,i*500+"px","100px"),emptySnapshot());
const key = keyOf({a,b});
const pending = connect(nodes,a,b);
const first = assignEvent(model,pending,key,"eat");

it("keeps placement and holders local and accepts an event on an existing pair",()=>{
  expect(relationshipTurn(emptySnapshot(),nodes,false)).toBe("draft");
  expect(relationshipTurn(nodes,pending,false)).toBe("draft");
  expect(relationshipTurn(nodes,first,false)).toBe("complete");
  expect(relationshipTurn(nodes,cancelHolder(nodes,pending,key),false)).toBe("draft");
});

it("separates detaching an event, cancelling a replacement and deleting a connection",()=>{
  const detached=connect(release(first,"eat"),a,b);
  expect(relationshipTurn(first,detached,true)).toBe("draft");
  expect(relationshipTurn(first,cancelHolder(first,detached,key),true)).toBe("draft");
  expect(relationshipTurn(first,assignEvent(model,detached,key,"wash"),true)).toBe("complete");
  const revised=assignEvent(model,connect(disconnect(first,key),a,c),keyOf({a,b:c}),"eat");
  expect(relationshipTurn(first,revised,true)).toBe("complete");
  const two=assignEvent(model,connect(first,a,c),keyOf({a,b:c}),"wash");
  expect(relationshipTurn(two,removePiece(two,a,null),true)).toBe("invalid");
});

it("shows saved multi-argument events on the collaborative graph without modifying slots",()=>{
  const saved={...first,slots:[...first.slots,{pieceId:c,slotId:"eat:location",mode:"connected" as const}]};
  const root=document.createElement("div");
  root.innerHTML=renderToStaticMarkup(<StoryLinks collaborative model={model} snapshot={saved} editable={false}
    zoom={1} gesture={null} sceneFor={()=>undefined} selectedEvent={null} assign={()=>{}} change={()=>{}}/>);
  expect(root.querySelector('.story-midpoint[data-event-id="eat"]')?.textContent).toBe("eat");
  expect(root.querySelectorAll("svg line")).toHaveLength(3);
  expect(saved.slots).toHaveLength(3);
});

it.each([false,true])("removes just one relationship and protects shared nodes (corrections=%s)",correcting=>{
  const secondKey=keyOf({a,b:c});
  const two=assignEvent(model,connect(first,a,c),secondKey,"wash");
  const deleted=disconnect(two,key);
  expect(relationshipTurn(two,deleted,correcting)).toEqual({removeEventId:"eat"});
  expect(deleted.loosePieces).toEqual(two.loosePieces);
  expect(deleted.placedEvents.map(e=>e.eventId)).toEqual(["wash"]);
  expect(deleted.slots.map(s=>s.pieceId).sort()).toEqual([a,c].sort());
  expect(deleted.pendingLinks).toEqual([]);
  expect(relationshipTurn(two,removePiece(two,a,null),correcting)).toBe("invalid");
  const withoutLeaf=removePiece(two,b,null);
  expect(relationshipTurn(two,withoutLeaf,correcting)).toEqual({removeEventId:"eat"});
  expect(withoutLeaf.slots).toEqual(deleted.slots);
  expect(withoutLeaf.placedEvents).toEqual(deleted.placedEvents);
  expect(withoutLeaf.loosePieces.map(p=>p.pieceId)).toEqual([a,c]);
});
