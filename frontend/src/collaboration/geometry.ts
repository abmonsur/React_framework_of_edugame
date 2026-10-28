import type { GraphNode } from "@mosaic/shared";
import type { Point } from "../puzzle/geometry";
// Generic shared-graph formulas from createSharedGraph/renderGraph/drawGraphEdges.
export function collaborativeLayout(nodes: GraphNode[], viewportWidth: number) {
  const groups = new Map<string,GraphNode[]>();
  for (const node of nodes) { const key = node.id.includes(":") ? node.id.split(":")[0] : node.id; groups.set(key,[...(groups.get(key) || []),node]); }
  const clusters = [...groups.values()].map(members => { const head = members.find(node => node.type === "action") || members[0]; return { head, args: members.filter(node => node !== head) }; });
  const maxArgs = Math.max(1,...clusters.map(cluster => cluster.args.length));
  const clusterW = Math.max(150,maxArgs*150+(maxArgs-1)*16); const cellW=clusterW+48; const cellH=74+46+74+56;
  const perRow=Math.max(1,Math.floor((Math.max(viewportWidth,760)-16)/cellW));
  const positions=new Map<string,Point>();
  clusters.forEach((cluster,index) => { const x=16+(index%perRow)*cellW+24; const y=16+Math.floor(index/perRow)*cellH+28; positions.set(cluster.head.id,{x:x+clusterW/2,y:y+37}); const row=cluster.args.length*150+(cluster.args.length-1)*16; cluster.args.forEach((node,i) => positions.set(node.id,{x:x+(clusterW-row)/2+75+i*166,y:y+74+46+37})); });
  return { positions,width:perRow*cellW+16,height:Math.ceil(clusters.length/perRow)*cellH+16 };
}
export function collaborativeCurve(start: Point,end: Point) {
  const dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy)||1;
  const a={x:start.x+dx/length*70,y:start.y+dy/length*70}; const b={x:end.x-dx/length*78,y:end.y-dy/length*78}; const bend=Math.min(44,Math.abs(dx)*.14);
  return { d:`M ${a.x} ${a.y} C ${a.x+dx*.35} ${a.y-bend}, ${b.x-dx*.35} ${b.y-bend}, ${b.x} ${b.y}`,label:{x:(a.x+b.x)/2,y:(a.y+b.y)/2-bend-4} };
}
