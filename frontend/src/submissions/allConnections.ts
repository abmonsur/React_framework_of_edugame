import type { Submission } from "./types";

export type Student = { id: string; name: string; color: string };
export type Connection = {
  id: string; pair: string; a: string; b: string; eventId: string;
  students: Student[]; count: number;
};
export type Filter = "All Connections" | "Shared Connections" | "Relationship Variations";

export function variations(edges: Connection[]) {
  const seen = new Set<string>(), multiple = new Set<string>();
  for (const edge of edges) {
    if (seen.has(edge.pair)) multiple.add(edge.pair);
    seen.add(edge.pair);
  }
  return multiple;
}

export function aggregate(submissions: Submission[], name: (id:string) => string) {
  const players = new Map<string,Student>(), nodes = new Map<string,string>();
  const connections = new Map<string,Connection>();
  const actions = new Map<string,string>();
  let incomplete = 0;
  for (const sub of submissions) {
    const student = {id:sub.playerId, name:name(sub.playerId), color:sub.color};
    players.set(student.id,student);
    function add(left:string, right:string, eventId:string) {
      if (!left || !right || left === right || !eventId) return;
      const [a,b] = [left,right].sort();
      const pair = JSON.stringify([a,b]), id = JSON.stringify([a,b,eventId]);
      const edge = connections.get(id) || {id,pair,a,b,eventId,students:[] as Student[],count:0};
      if (!edge.students.some(s => s.id === student.id)) edge.students.push(student);
      edge.count = edge.students.length;
      connections.set(id,edge);
    }

    // The reference adapter resolves current progress and historical proposal
    // metadata. Pair within one student's event before comparing across players.
    const events = new Map<string,Map<string,string>>();
    for (const {eventId,pieceId,piece,slot} of sub.placements) {
      if (!eventId || !pieceId) continue;
      if (!nodes.has(pieceId) || nodes.get(pieceId) === pieceId) nodes.set(pieceId,piece.value || pieceId);
      const group = events.get(eventId) || new Map<string,string>();
      group.set(pieceId,slot.role);
      events.set(eventId,group);
    }
    for (const [eventId,group] of events) {
      if (group.size < 2) { incomplete++; continue; }
      // Match the review board's first-endpoint convention for legacy events.
      const roles = ["agent","patient","location","time"];
      const [first,...rest] = [...group.keys()].sort((a,b) => roles.indexOf(group.get(a)!) - roles.indexOf(group.get(b)!));
      for (const other of rest) add(first,other,eventId);
    }
    // Older non-puzzle proposals contain direct edges with no event catalogue.
    if (!sub.placements.length && sub.proposal.metadata?.type !== "puzzle-board") {
      for (const edge of sub.edges) {
        const eventId = edge.eventId || edge.sourceEventId || "legacy:"+edge.label;
        actions.set(eventId,edge.label);
        add(edge.source,edge.target,eventId);
      }
    }
  }
  const edges = [...connections.values()].sort((a,b) => a.id.localeCompare(b.id));
  const students = [...players.values()];
  return {students,edges,nodes,actions,incomplete,metrics:{
    players:students.length, unique:edges.length, shared:edges.filter(e => e.count > 1).length,
    variations:variations(edges).size,
  }};
}

export function visibleConnections(edges: Connection[], excluded: Set<string>, mode: Filter) {
  const selected = edges.flatMap(edge => {
    const students = edge.students.filter(s => !excluded.has(s.id));
    return students.length ? [{...edge,students,count:students.length}] : [];
  });
  if (mode === "Shared Connections") return selected.filter(e => e.count > 1);
  if (mode === "Relationship Variations") {
    const multiple = variations(selected);
    return selected.filter(e => multiple.has(e.pair));
  }
  return selected;
}
