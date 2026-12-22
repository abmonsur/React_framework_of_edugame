import { eventDiameter, eventSize } from "../puzzle/eventSize";
import type { Rect } from "../puzzle/geometry";
import { segment } from "../puzzle/links";
import { layoutConnections } from "../submissions/allLayout";
import type { Connection } from "../submissions/allConnections";
import type { ResultsGame, GraphScore } from "./types";

export type ReviewScore = GraphScore & {
  assignments: boolean;
  connections: {id?:string; missing?:boolean; alternatives?:string[]; a:string; b:string; action:string; eventId:string; correct:boolean; endpoints?:[boolean,boolean]; scene?:number}[];
};

export const statusLabels = {Correct:"✓ Correct", Incorrect:"✕ Incorrect", Missing:"◇ Missing"};
export type ReviewStatus = keyof typeof statusLabels;

export function relationshipStatus(c: ReviewScore["connections"][number]): ReviewStatus {
  if (c.missing) return "Missing";
  const correct = c.endpoints ? c.endpoints[0] && c.endpoints[1] : c.correct;
  return correct ? "Correct" : "Incorrect";
}

export function relationshipSegments({x1,y1,x2,y2}: {x1:number; y1:number; x2:number; y2:number}) {
  // Stop at the rim so dimmed circles never show a stroke through their text.
  const fraction = Math.max(0, 1-eventDiameter/Math.hypot(x2-x1,y2-y1))/2;
  const dx = (x2-x1)*fraction, dy = (y2-y1)*fraction;
  return [
    {x1,y1,x2:x1+dx,y2:y1+dy},
    {x1:x2,y1:y2,x2:x2-dx,y2:y2-dy},
  ];
}

export function reviewEdges(nodes: ResultsGame["nodes"], score: ReviewScore) {
  const labels = new Map(nodes.map(n => [n.id,n.label]));
  return score.connections.map((c,index) => ({
    ...c, status:relationshipStatus(c), first:labels.get(c.a), second:labels.get(c.b), id:c.id ?? String(index), pair:JSON.stringify([c.a,c.b].sort()),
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
    const label = {left:route.mid.left-eventSize.width/2, top:route.mid.top-eventSize.height/2, ...eventSize};
    if (!reserve(label)) return layoutConnections(edges);
    paths.set(edge.id,{line:route.line,label});
  }
  return {nodes,paths,width:Math.max(...cards.map(r=>r.left+r.width))+40,
    height:Math.max(...cards.map(r=>r.top+r.height))+40};
}
