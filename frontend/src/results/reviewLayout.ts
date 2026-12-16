import type { Rect } from "../puzzle/geometry";
import { segment } from "../puzzle/links";
import { layoutConnections } from "../submissions/allLayout";
import type { Connection } from "../submissions/allConnections";
import type { ResultsGame, GraphScore } from "./types";

export type ReviewScore = GraphScore & {
  assignments: boolean;
  connections: {a:string; b:string; action:string; eventId:string; correct:boolean; endpoints?:[boolean,boolean]; scene?:number; focusIds:string[]}[];
};

export const statusLabels = {Correct:"✓ Correct", Partial:"◐ Partially correct", Incorrect:"✕ Incorrect"};
export type ReviewStatus = keyof typeof statusLabels;

export function relationshipStatus(c: ReviewScore["connections"][number]): ReviewStatus {
  if (!c.endpoints) return c.correct ? "Correct" : "Incorrect";
  const [a,b] = c.endpoints;
  return a && b ? "Correct" : a || b ? "Partial" : "Incorrect";
}

// Automatic layout starts at the newly placed node, which may be either end.
// Identify the port on A's rectangle before coloring either half.
export function scoredSegments(line: {x1:number; y1:number; x2:number; y2:number}, a: Rect,
  edge: ReviewScore["connections"][number]) {
  const {x1,y1,x2,y2} = line;
  const startAtA = x1 >= a.left-.01 && x1 <= a.left+a.width+.01 &&
    y1 >= a.top-.01 && y1 <= a.top+a.height+.01;
  const [first,second] = edge.endpoints ?? [edge.correct,edge.correct];
  const mid = {x2:(x1+x2)/2, y2:(y1+y2)/2};
  return [
    {x1,y1,...mid,correct:startAtA ? first : second},
    {x1:x2,y1:y2,...mid,correct:startAtA ? second : first},
  ];
}

export function reviewEdges(nodes: ResultsGame["nodes"], score: ReviewScore) {
  const labels = new Map(nodes.map(n => [n.id,n.label]));
  return score.connections.map((c,index) => ({
    ...c, status:relationshipStatus(c), first:labels.get(c.a), second:labels.get(c.b), id:String(index), pair:JSON.stringify([c.a,c.b].sort()),
    label:[labels.get(c.a),c.action,labels.get(c.b)].join(" — "),
    students:[], count:0,
  }));
}

export function reviewLayout(pieces: {id:string; left?:string; top?:string}[], edges: Connection[]) {
  const nodes = new Map<string, Rect>();
  const paths: ReturnType<typeof layoutConnections>["paths"] = new Map();
  const cards: Rect[] = [];
  function reserve(rect: Rect) {
    if (cards.some(r => r.left < rect.left+rect.width+6 && rect.left < r.left+r.width+6 &&
      r.top < rect.top+rect.height+6 && rect.top < r.top+r.height+6)) return false;
    cards.push(rect);
    return true;
  }
  if (!pieces.length || pieces.some(p => !Number.isFinite(parseFloat(p.left || "")) ||
    !Number.isFinite(parseFloat(p.top || "")))) return layoutConnections(edges);
  const x = Math.min(...pieces.map(p => parseFloat(p.left!)))-40;
  const y = Math.min(...pieces.map(p => parseFloat(p.top!)))-40;
  for (const p of pieces) {
    const rect = {left:parseFloat(p.left!)-x, top:parseFloat(p.top!)-y, width:210, height:96};
    if (!reserve(rect)) return layoutConnections(edges);
    nodes.set(p.id,rect);
  }
  for (const edge of edges) {
    const route = segment(nodes.get(edge.a)!,nodes.get(edge.b)!);
    if (!route) return layoutConnections(edges);
    const label = {left:route.mid.left-108, top:route.mid.top-49, width:216, height:98};
    if (!reserve(label)) return layoutConnections(edges);
    paths.set(edge.id,{line:route.line,label});
  }
  return {nodes,paths,width:Math.max(...cards.map(r=>r.left+r.width))+40,
    height:Math.max(...cards.map(r=>r.top+r.height))+40};
}
