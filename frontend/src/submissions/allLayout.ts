import type { Connection } from "./allConnections";
import { segment } from "../puzzle/links";
import type { Rect } from "../puzzle/geometry";

type Line = {x1:number; y1:number; x2:number; y2:number};
type Route = {line:Line; label:Rect};
type Pair = {a:string; b:string; edges:Connection[]};
// The same dimensions are applied to the DOM through the returned rectangles.
const nodeSize = {width:210,height:96};
const card = {width:216,height:98}; // includes both lines of attribution
const clearance = 20;
const lane = card.height + clearance;
const center = (r:Rect) => ({x:r.left+r.width/2,y:r.top+r.height/2});
const overlaps = (a:Rect,b:Rect) => a.left < b.left+b.width+16 && b.left < a.left+a.width+16 &&
  a.top < b.top+b.height+16 && b.top < a.top+a.height+16;

function crosses(a:Line,b:Line) {
  const side = (l:Line,x:number,y:number) => (l.x2-l.x1)*(y-l.y1)-(l.y2-l.y1)*(x-l.x1);
  return side(a,b.x1,b.y1)*side(a,b.x2,b.y2)<0 && side(b,a.x1,a.y1)*side(b,a.x2,a.y2)<0;
}
function through(l:Line,r:Rect) {
  const x = r.left, y = r.top, u = x+r.width, v = y+r.height;
  return crosses(l,{x1:x,y1:y,x2:u,y2:v}) || crosses(l,{x1:x,y1:v,x2:u,y2:y});
}

function routes(pair:Pair, a:Rect,b:Rect): Route[] {
  const p = center(a), q = center(b);
  return pair.edges.map((_,i) => {
    const offset = (i-(pair.edges.length-1)/2)*lane;
    // Parallel lanes use matching ports on the two facing sides.
    const sign = Math.sign(q.x-p.x);
    const line = pair.edges.length === 1 ? segment(a,b)!.line : {
      x1:p.x+sign*a.width/2, y1:p.y+offset, x2:q.x-sign*b.width/2, y2:q.y+offset,
    };
    return {line,label:{left:(line.x1+line.x2-card.width)/2,top:(line.y1+line.y2-card.height)/2,...card}};
  });
}

// Grow a connected component from its busiest node. Prefer short links,
// then penalize crossings and reserve the full midpoint card footprint.
function component(ids:string[], adjacent:Map<string,Pair[]>) {
  const nodes = new Map<string,Rect>(), paths = new Map<string,Route>();
  const remaining = new Set(ids);
  const height = (id:string) => nodeSize.height + lane*(Math.max(...adjacent.get(id)!.map(p => p.edges.length))-1);
  // Two adjacent spokes need a full card between their halfway points.
  const stepX = Math.max(nodeSize.width+card.width,2*card.width) + 4*clearance;
  const stepY = Math.max(2*card.height,Math.max(...ids.map(height))+card.height) + 4*clearance;
  const other = (pair:Pair,id:string) => pair.a===id ? pair.b : pair.a;
  const occupied:Rect[] = [];
  // Compare directions in grid units so tall and wide cards get equal weight.
  function direction(a:Rect,b:Rect) {
    const p=center(a), q=center(b);
    const x=(q.x-p.x)/stepX, y=(q.y-p.y)/stepY;
    const length=Math.hypot(x,y);
    return {x:x/length,y:y/length,length};
  }
  function branchCost(hub:string, candidate:Rect) {
    const origin = nodes.get(hub)!;
    const ray = direction(origin,candidate);
    let closest = -1;
    for (const pair of adjacent.get(hub)!) {
      const neighbor = nodes.get(other(pair,hub));
      if (!neighbor) continue;
      const previous = direction(origin,neighbor);
      closest = Math.max(closest,ray.x*previous.x+ray.y*previous.y);
    }
    // Spread branches into open sectors. Avoid a collinear second spoke
    // when more neighbors are still to come.
    const degree = adjacent.get(hub)!.length;
    const target = Math.cos(2*Math.PI/Math.max(2,degree));
    return 280*ray.length + (degree===2 ? 85 : 700)*Math.abs(closest-target);
  }
  while (remaining.size) {
    const rank = (id:string) => adjacent.get(id)!.reduce((n,p) => n+(nodes.has(other(p,id)) ? ids.length+1 : 1),0);
    const id = [...remaining].sort((a,b) => rank(b)-rank(a) || a.localeCompare(b))[0];
    const placed = adjacent.get(id)!.filter(p => nodes.has(other(p,id)));
    const origin = placed.length ? center(nodes.get(other(placed[0],id))!) : {x:0,y:0};
    const h = height(id);
    const hubs = placed.map(pair => other(pair,id));
    const extent = [...nodes.values()].map(center);
    const minX = Math.min(...extent.map(p=>p.x)), maxX = Math.max(...extent.map(p=>p.x));
    const minY = Math.min(...extent.map(p=>p.y)), maxY = Math.max(...extent.map(p=>p.y));
    let best: {cost:number; node:Rect; lines:Route[]; collision:boolean} | undefined;
    const searchLimit = Math.max(4,Math.ceil(Math.sqrt(occupied.length)));
    for (let ring=0; ring<=ids.length+1; ring++) {
      for (let x=-ring;x<=ring;x++) for (let y=-ring;y<=ring;y++) {
        if (Math.max(Math.abs(x),Math.abs(y))!==ring) continue;
        const cx = origin.x+x*stepX, cy = origin.y+y*stepY;
        const node = {left:cx-nodeSize.width/2,top:cy-h/2,width:nodeSize.width,height:h};
        if (occupied.some(r => overlaps(r,node))) continue;
        if (placed.some(p => p.edges.length>1 && nodes.get(other(p,id))!.left===node.left)) continue;
        const lines = placed.flatMap(p => routes(p,node,nodes.get(other(p,id))!));
        const spanX = (Math.max(maxX,cx)-Math.min(minX,cx))/stepX;
        const spanY = (Math.max(maxY,cy)-Math.min(minY,cy))/stepY;
        let cost = 90*Math.max(spanX,spanY) + 30*(Math.max(0,spanX-2)**2 + Math.max(0,spanY-2)**2) + hubs.reduce((sum,hub)=>sum+branchCost(hub,node),0);
        let collision = false;
        for (const {line} of paths.values()) if (through(line,node)) cost+=30000;
        lines.forEach(({line,label},index) => {
          // Avoid running a new line through another new midpoint in a cycle.
          if (lines.some((r,i) => i!==index && through(line,r.label))) cost+=30000;
          if (occupied.some(r => overlaps(label,r)) || overlaps(label,node) ||
              lines.slice(0,index).some(r => overlaps(label,r.label))) collision=true;
          if (occupied.some(r => through(line,r))) cost+=30000;
          for (const old of paths.values()) {
            if (through(old.line,label)) cost+=30000;
            if (crosses(old.line,line)) cost+=1200;
          }
        });
        if (!best || (best.collision && !collision) || (best.collision===collision && cost<best.cost)) {
          best={cost,node,lines,collision};
        }
      }
      if (best && ((!best.collision && (best.cost<30000 || ring>=4)) || ring>=searchLimit)) break;
    }
    const {node,lines} = best!;
    nodes.set(id,node);
    occupied.push(node,...lines.map(r => r.label));
    placed.flatMap(p=>p.edges).forEach((edge,i) => paths.set(edge.id,lines[i]));
    remaining.delete(id);
  }
  return {nodes,paths,occupied};
}

export function layoutConnections(edges: Connection[]) {
  const pairs = new Map<string,Pair>(), adjacent = new Map<string,Pair[]>();
  for (const edge of [...edges].sort((a,b) => a.id.localeCompare(b.id))) {
    let pair = pairs.get(edge.pair);
    if (!pair) {
      pair = {a:edge.a,b:edge.b,edges:[]};
      pairs.set(edge.pair,pair);
      for (const id of [edge.a,edge.b]) {
        const list = adjacent.get(id) || [];
        list.push(pair);
        adjacent.set(id,list);
      }
    }
    pair.edges.push(edge);
  }
  const seen = new Set<string>(), nodes = new Map<string,Rect>(), paths = new Map<string,Route>();
  const parts = [];
  for (const id of adjacent.keys()) {
    if (seen.has(id)) continue;
    const ids = [id];
    seen.add(id);
    for (const next of ids) for (const pair of adjacent.get(next)!) {
      for (const end of [pair.a,pair.b]) if (!seen.has(end)) { ids.push(end); seen.add(end); }
    }
    const part = component(ids,adjacent);
    const left = Math.min(...part.occupied.map(r => r.left)), top = Math.min(...part.occupied.map(r => r.top));
    parts.push({...part,left,top,width:Math.max(...part.occupied.map(r => r.left+r.width))-left,
      height:Math.max(...part.occupied.map(r => r.top+r.height))-top});
  }
  const target = Math.sqrt(parts.reduce((sum,p) => sum+(p.width+80)*(p.height+80),0)*1.6);
  let x=40,y=40,row=0,width=0;
  for (const part of parts) {
    if (x>40 && x+part.width>target+40) { x=40;y+=row+80;row=0; }
    const dx=x-part.left, dy=y-part.top;
    const shift = (r:Rect) => ({...r,left:r.left+dx,top:r.top+dy});
    for (const [id,r] of part.nodes) nodes.set(id,shift(r));
    for (const [id,{line:l,label}] of part.paths) paths.set(id,{label:shift(label),
      line:{x1:l.x1+dx,x2:l.x2+dx,y1:l.y1+dy,y2:l.y2+dy}});
    width=Math.max(width,x+part.width+40);
    row=Math.max(row,part.height);
    x+=part.width+80;
  }
  return {nodes,paths,width,height:y+row+40};
}
