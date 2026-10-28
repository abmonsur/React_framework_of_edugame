import { useLayoutEffect, useRef, useState } from "react";
import { GraphCanvas, GraphArrow, GraphEdge } from "../puzzle/GraphCanvas";
import { GraphNode } from "../puzzle/GraphNode";
import { GraphViewport, ZoomControls } from "../puzzle/GraphViewport";
import { useGraphViewport } from "../submissions/useGraphViewport";
import { collaborativeLayout, collaborativeCurve } from "./geometry";
import { proposalEdges, sameEdge } from "./model";
import type { CollaborationGame } from "./types";
export function GenericCollaborativeGraph({ game, userId, identity, selected, select, children, guide }: { game: CollaborationGame; userId: string; identity: string; selected: string; select(id: string): void; children: React.ReactNode; guide: React.ReactNode }) {
  const root=useRef<HTMLDivElement>(null); const [width,setWidth]=useState(760);
  useLayoutEffect(() => { const element=root.current!; const observer=new ResizeObserver(() => { if (element.clientWidth) setWidth(element.clientWidth); });observer.observe(element);return () => observer.disconnect(); },[]);
  const layout=collaborativeLayout(game.nodes,width);
  const viewport=useGraphViewport(root,`collaborative:${identity}`,"lens",game.constructionRevision,{width:layout.width,height:layout.height});
  const actionable=new Set(proposalEdges(game).filter(row => row.playerId === userId && !game.sharedEdges.some(edge => sameEdge(edge,row.edge))).flatMap(row => [row.edge.source,row.edge.target]));
  const marker=`shared-generic-${game.id}`;
  return <div ref={root} data-native-collaboration="true"><div className="board-heading"><h3>MOSAIC Board</h3><div className="mp-shared-graph-actions"><ZoomControls idPrefix="reactSharedGeneric" label="Collaborative board zoom" value={viewport.view.user} change={viewport.change}/>{children}</div></div><div className="mp-graph-surface"><GraphViewport id="reactSharedGraphViewport" variant="lens" className="mp-graph" stageStyle={viewport.stageStyle} data-native-graph-viewport {...viewport.handlers}><div className="mp-graph-canvas" data-native-graph-content style={viewport.contentStyle}>
    <GraphCanvas className="mp-edge-svg" viewBox={`0 0 ${layout.width} ${layout.height}`} aria-hidden="true"><defs><GraphArrow id={marker} color="#617189"/></defs>{game.sharedEdges.map(edge => { const source=layout.positions.get(edge.source),target=layout.positions.get(edge.target);if (!source || !target) return null;const curve=collaborativeCurve(source,target);return <g key={edge.id}><GraphEdge className="mp-edge-line" data-edge-id={edge.id} d={curve.d} marker={marker}/><text className="mp-edge-label" x={curve.label.x} y={curve.label.y}>{edge.label}</text></g>; })}</GraphCanvas>
    {game.nodes.map(node => {const point=layout.positions.get(node.id)!;return <GraphNode key={node.id} role="button" tabIndex={0} className={`mp-node ${node.ownerIds?.includes(userId) ? "owned" : ""} ${selected === node.id ? "selected" : ""} ${actionable.has(node.id) ? "actionable" : ""}`} data-node-id={node.id} style={{left:point.x,top:point.y}} onPointerDown={event => event.stopPropagation()} onClick={() => select(node.id)} onKeyDown={event => {if(event.key === "Enter" || event.key === " "){event.preventDefault();select(node.id);}}}><strong>{node.label}</strong><small>{node.ownerNames?.join(", ") || node.type}</small></GraphNode>; })}
  </div></GraphViewport>{guide}</div></div>;
}
