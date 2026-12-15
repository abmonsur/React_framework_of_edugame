import type { Point } from "./geometry";

type Line = {start:Point; end:Point};
type Holder = {left:number; top:number; right:number; bottom:number};
export const lineRadius = 20; // CSS pixels, independent of board zoom

function distance(p:Point,{start,end}:Line) {
  const dx=end.x-start.x, dy=end.y-start.y;
  const fraction=((p.x-start.x)*dx+(p.y-start.y)*dy)/(dx*dx+dy*dy || 1);
  const t=Math.max(0,Math.min(1,fraction));
  return Math.hypot(p.x-start.x-t*dx,p.y-start.y-t*dy);
}

// A holder takes precedence over any line crossing it. Use screen space for
// both geometries, including fractional borders and the board's scroll offset.
export function nearestTarget(p:Point, targets: {key:string; holder?:Holder; line?:Line}[]) {
  let nearest:string|null=null, best=Infinity;
  for (const {key,holder,line} of targets) {
    let score=Infinity;
    if (holder && p.x>=holder.left-2 && p.x<=holder.right+2 && p.y>=holder.top-2 && p.y<=holder.bottom+2) {
      score=Math.hypot(p.x-(holder.left+holder.right)/2,p.y-(holder.top+holder.bottom)/2);
    } else if (line) {
      const d=distance(p,line);
      if (d<=lineRadius) score=10000+d;
    }
    if (score<best) { best=score; nearest=key; }
  }
  return nearest;
}

export function eventTarget(host:HTMLElement,x:number,y:number) {
  const viewport=host.querySelector("[data-puzzle-viewport]");
  if (!viewport) return null;
  const bounds=viewport.getBoundingClientRect();
  if (x<bounds.left || x>bounds.right || y<bounds.top || y>bounds.bottom) return null;

  // Resolve the visible holder before inspecting SVG geometry. Both elements
  // carry the same connection key, so hover and release select one assignment.
  const holders=[...viewport.querySelectorAll<HTMLElement>(".story-midpoint[data-story-link]")];
  const holderKey=nearestTarget({x,y},holders.map(el=>({
    key:el.dataset.storyLink!, holder:el.getBoundingClientRect(),
  })));
  if (holderKey) return holderKey;

  const svg=viewport.querySelector<SVGSVGElement>("svg.story-line");
  const transform=svg?.getScreenCTM();
  if (!svg || !transform) return null;
  const point=(x:number,y:number) => new DOMPoint(x,y).matrixTransform(transform);
  return nearestTarget({x,y}, [...svg.querySelectorAll<SVGLineElement>("line[data-story-link]")].map(el=>({
    key:el.dataset.storyLink!,
    line:{
      start:point(el.x1.baseVal.value,el.y1.baseVal.value),
      end:point(el.x2.baseVal.value,el.y2.baseVal.value),
    },
  })));
}
