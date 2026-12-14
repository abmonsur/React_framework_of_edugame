import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { relativeRect, type Rect, type Point } from "../puzzle/geometry";
import { orthogonalReferenceRoute } from "../submissions/geometry";
import type { ResultEdge } from "./types";
// Shared imported graph uses directed rectangle anchors, not the private-grid agent reversal.
export function useResultsGeometry(root: RefObject<HTMLElement | null>, scale: number, edges: ResultEdge[], revision: string) {
  const [geometry,setGeometry]=useState<Record<string,{d:string;label:Point}>>({});
  const live=useRef({scale,edges});live.current={scale,edges};const frame=useRef(0);
  const measure=useRef(()=>{});
  measure.current=()=>{
    const content=root.current?.querySelector<HTMLElement>("[data-native-graph-content]");if(!content)return;
    const bounds=content.getBoundingClientRect();if(!bounds.width || !bounds.height)return;
    const cache=new Map<Element,Rect>();const read=(el:Element)=>{let rect=cache.get(el);if(!rect){rect=relativeRect(el.getBoundingClientRect(),bounds,live.current.scale);cache.set(el,rect);}return rect;};
    const nodes=new Map([...content.querySelectorAll<HTMLElement>("[data-node-id]")].map(node=>[node.dataset.nodeId,node]));const next:typeof geometry={};const labels:Point[]=[];
    for(const edge of live.current.edges){const source=nodes.get(edge.source),target=nodes.get(edge.target);if(!source || !target)continue;const routed=orthogonalReferenceRoute(read(source),read(target),[...nodes.values()].filter(node=>node!==source&&node!==target).map(read),labels);labels.push(routed.label);next[edge.id]=routed;}
    setGeometry(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
  };
  useLayoutEffect(()=>{
    const host=root.current;if(!host)return;const transitioning=new Set<EventTarget>();
    const schedule=()=>{if(!frame.current)frame.current=requestAnimationFrame(()=>{frame.current=0;measure.current();if(transitioning.size)schedule();});};
    const transition=(event:TransitionEvent)=>{if(event.propertyName!=="transform" || !(event.target instanceof Element) || !event.target.matches("[data-node-id]"))return;if(event.type==="transitionrun")transitioning.add(event.target);else transitioning.delete(event.target);schedule();};
    const observer=new ResizeObserver(schedule);observer.observe(host);host.querySelectorAll("[data-node-id]").forEach(node=>observer.observe(node));host.addEventListener("transitionrun",transition);host.addEventListener("transitionend",transition);host.addEventListener("transitioncancel",transition);host.addEventListener("load",schedule,true);host.addEventListener("scroll",schedule,true);schedule();
    return()=>{cancelAnimationFrame(frame.current);frame.current=0;observer.disconnect();host.removeEventListener("transitionrun",transition);host.removeEventListener("transitionend",transition);host.removeEventListener("transitioncancel",transition);host.removeEventListener("load",schedule,true);host.removeEventListener("scroll",schedule,true);};
  },[revision]);
  useLayoutEffect(()=>{const id=requestAnimationFrame(()=>measure.current());return()=>cancelAnimationFrame(id);},[scale,revision]);
  return geometry;
}
