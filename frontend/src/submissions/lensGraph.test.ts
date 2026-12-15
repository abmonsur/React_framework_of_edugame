import { expect, it } from "vitest";
import { sourceRelationships } from "./sourceEvidence";
import { lensGraph, relationshipsByEvent } from "./lensGraph";
import type { Submission } from "./types";

const name = (id: string) => id;
function answer(id: string, eventId: string, ...pieces: string[]): Submission {
  const placements = pieces.map((pieceId, i) => {
    const role = i ? "patient" : "agent";
    const slotId = eventId + ":" + role;
    return {eventId, slotId, pieceId, mode:"connected", piece:{role, label:role, value:"same label"},
      slot:{role, slotId, label:role, relation:role}};
  });
  const edges = placements.map(p => ({id:id+"-"+p.slotId, eventId, label:p.slot.role,
    source:"action", target:p.piece.value, connectionId:JSON.stringify([p.slotId,p.pieceId])}));
  return {id, playerId:id, color:id, type:"proposal", label:id, meta:"", placements, edges,
    proposal:{id, playerId:id, status:"submitted", createdAt:"", change:{action:"batch"},
      metadata:{type:"puzzle-board", puzzle:{events:[{id:eventId, order:0, trigger:"action",
        slots:placements.map(p => p.slot)}]}}}};
}

it("merges reversed submissions while preserving branches, colors and parallel events", () => {
  const answers = [answer("red","e","a","b"), answer("blue","e","b","a"),
    answer("green","e","a","c"), answer("orange","f","a","b")];
  const graph = lensGraph(answers,name);
  expect(graph.nodes.size).toBe(3);
  expect(graph.edges).toHaveLength(3);
  expect(graph.edges.find(e => e.count === 2)?.students.map(s => s.color)).toEqual(["red","blue"]);
  expect(lensGraph(answers,name,"e").edges).toHaveLength(2);
  expect(lensGraph(answers,name,"f").edges).toHaveLength(1);
  expect(lensGraph(answers,name,"empty").edges).toEqual([]);
});

it("does not draw hidden placements or pair partial answers across students", () => {
  const sub = answer("red","e","a","hidden");
  sub.edges.pop();
  const graph = lensGraph([sub,answer("blue","e","b")],name);
  expect(graph.nodes.has("hidden")).toBe(false);
  expect(graph.edges).toEqual([]);
});

it("limits source pairs to the selected event and submitted snapshot", () => {
  const sub = answer("red","e","a","b");
  sub.edges = [];
  const slots = sub.placements.map(({slotId,pieceId}) => ({slotId,pieceId,mode:"connected" as const}));
  Object.assign(sub.proposal.metadata!, {puzzleProgress:{slots}});
  expect(lensGraph([sub],name,"e",true).edges).toHaveLength(1);
  expect(lensGraph([sub],name,"f",true).edges).toEqual([]);
  slots.pop();
  expect(lensGraph([sub],name,"e",true).edges).toEqual([]);
});

const story = {id:"story", revision:"r1", text:"First. Second.", available:true, offsetUnit:"utf-16" as const};
function snapshot(id: string, event: string, ...pieces: string[]) {
  const sub = answer(id,event,...pieces);
  const slots = sub.placements.map(({slotId,pieceId}) => ({slotId,pieceId}));
  const connections: Record<string, unknown[]> = {};
  Object.assign(sub.proposal.metadata!, {argumentModelVersion:2, puzzleProgress:{slots, evidence:{version:1, connections}}});
  return {sub, connections};
}

it("counts unique pairs consistently across lenses and counts shared pairs once per contributor", () => {
  const a = snapshot("A","one","x","y").sub;
  const subs = [a, a, snapshot("B","one","y","x").sub, snapshot("C","one","x","z").sub,
    snapshot("D","two","x","y").sub, snapshot("E","empty","x").sub];
  const grouped = relationshipsByEvent(lensGraph(subs,name));
  const events = sourceRelationships(subs,name,story,name);
  for (const event of events) expect(event.count).toBe(grouped.get(event.id)?.length || 0);
  const first = events.find(e => e.id === "one")!;
  expect(first.count).toBe(2);
  expect(first.players.map(p => p.connections.length)).toEqual([1,1,1]);
  expect(events.find(e => e.id === "two")?.count).toBe(1);
  expect(events.find(e => e.id === "empty")?.players).toEqual([]);
});

it("combines validated passages from both endpoints without duplicates or cross-student evidence", () => {
  const {sub,connections} = snapshot("A","one","x","y");
  const quote = (start:number,end:number) => ({sourceId:story.id,sourceRevision:story.revision,
    start,end,text:story.text.slice(start,end)});
  connections[sub.edges[0].connectionId!] = [quote(0,6)];
  connections[sub.edges[1].connectionId!] = [quote(0,6),quote(7,14),{...quote(0,5),sourceRevision:"old"}];
  const [event] = sourceRelationships([sub,snapshot("B","one","y","x").sub],name,story,name);
  expect(event.players[0].connections).toHaveLength(1);
  expect(event.players[0].connections[0].passages.map(p => p.text)).toEqual(["First.","Second."]);
  expect(event.players[1].connections[0].passages).toEqual([]);
});
