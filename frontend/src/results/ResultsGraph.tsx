import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useLocation } from "react-router-dom";
import { useSession } from "../state/session";
import { GraphCanvas, GraphArrow, GraphEdge } from "../puzzle/GraphCanvas";
import { GraphNode } from "../puzzle/GraphNode";
import { GraphViewport, ZoomControls } from "../puzzle/GraphViewport";
import { SceneImage } from "../puzzle/StoryPanel";
import { useGraphViewport } from "../submissions/useGraphViewport";
import { collaborativeLayout, collaborativeCurve } from "../collaboration/geometry";
import { discussionFocus, discussionItems, eventId } from "../discussion/model";
import type { DiscussionGame } from "../discussion/types";
import { HighlightGuide } from "../collaboration/HighlightGuide";
import type { PuzzleEvent } from "../puzzle/types";
import { useResultsGeometry } from "./useResultsGeometry";
import { laterPhase, scoreForPhase, statusLabel, type ResultsGame, type ResultEdge } from "./types";
const roles=["agent","location","patient","time"];
const labels:Record<string,string>={action:"Action",agent:"Agent",patient:"Patient",location:"Where",time:"When"};
export function ResultsGraph() {
  const {game:raw,user,token,activeTab}=useSession();const {pathname}=useLocation();
  if(!raw || !user)return null;
  return <Graph game={raw as ResultsGame} userId={user.id} identity={`${user.id}:${token}:${raw.id}`} visible={laterPhase(raw.phase)&&activeTab==="shared"&&pathname===`/games/${encodeURIComponent(raw.id)}`}/>;
}
function Graph({game,userId,identity,visible}:{game:ResultsGame;userId:string;identity:string;visible:boolean}) {
  const root=useRef<HTMLDivElement>(null);const [width,setWidth]=useState(760),[selected,setSelected]=useState(""),[guide,setGuide]=useState(false);
  useLayoutEffect(()=>{const host=root.current!;const observer=new ResizeObserver(()=>{if(host.clientWidth)setWidth(host.clientWidth);});observer.observe(host);return()=>observer.disconnect();},[]);
  const score=scoreForPhase(game);const statuses=new Map((score?.edgeAnalyses || []).map(issue=>[issue.edge.id,issue.status || "incorrect"]));
  const edges:ResultEdge[]=[...game.sharedEdges];
  (score?.missingEdges || []).forEach((item,index)=>{if(!item.edge?.source || !item.edge?.target)return;const id=`missing:${item.edge.id || `${item.edge.source}:${item.edge.label}:${item.edge.target}:${index}`}`;edges.push({...item.edge,id,discussionMissing:true});statuses.set(id,"missing");});
  const focus=game.phase==="scoring_discussion"?discussionFocus(game as DiscussionGame):"";
  const focusedIssues=new Set((discussionItems(game as DiscussionGame).find(item=>item.eventId===focus)?.issues || []).map(issue=>issue.edgeId || issue.edge.id).filter(Boolean));
  const imported=Boolean(game.puzzleData?.events?.length);const nodes=new Map(game.nodes.map(node=>[node.id,node]));const represented=new Set<string>();
  const clusters=[...(game.puzzleData?.events || [])].sort((a,b)=>Number(a.order ?? 0)-Number(b.order ?? 0)||a.id.localeCompare(b.id)).map(event=>{
    const action=nodes.get(`${event.id}:action`);const args=roles.map(role=>({role,node:nodes.get(`${event.id}:${role}`)})).filter(entry=>entry.node);
    if(action)represented.add(action.id);args.forEach(entry=>represented.add(entry.node!.id));return {event,action,args};
  }).filter(cluster=>cluster.action || cluster.args.length);
  const loose=game.nodes.filter(node=>!represented.has(node.id));const looseRows=Math.ceil(loose.length/4);
  const layout=collaborativeLayout(game.nodes,width);
  const natural=imported ? {width:2800,height:Math.max(2800,56+clusters.length*330+Math.max(0,clusters.length-1)*28+(loose.length?56+looseRows*108+Math.max(0,looseRows-1)*14:0))}:game.nodes.length?layout:{width:760,height:420};
  const revision=JSON.stringify([game.nodes,edges,focus,visible]);
  // Imported graphs retain node-bounds fit; generic graphs use the same reusable viewport's fixed-layout fit.
  const viewport=useGraphViewport(root,`results:${identity}`,imported?"submission":"lens",revision,natural);
  const geometry=useResultsGeometry(root,viewport.scale,edges,revision);
  const lastFocus=useRef("");
  useLayoutEffect(()=>{if(!visible || !focus || lastFocus.current===focus)return;const id=requestAnimationFrame(()=>{const node=[...root.current!.querySelectorAll<HTMLElement>("[data-node-id]")].find(node=>eventId(node.dataset.nodeId)===focus);if(node){node.scrollIntoView({behavior:"smooth",block:"center",inline:"center"});lastFocus.current=focus;}});return()=>cancelAnimationFrame(id);},[visible,focus]);
  const marker=`results-${game.id}`;
  function node(node:ResultsGame["nodes"][number],role:string,event?:PuzzleEvent) {
    const focused=Boolean(focus&&eventId(node.id)===focus),dimmed=Boolean(focus&&!focused);
    const sceneIndex=event?.scene_index;const scenes=game.puzzleData?.scenes || [];
    const scene=Number.isInteger(sceneIndex)&&sceneIndex!>=0?scenes.find(scene=>scene.order===sceneIndex)||scenes[sceneIndex!]:undefined;
    const meta=event ? `Scene ${Number(event.scene_index ?? event.order ?? 0)+1} / Event ${Number(event.order ?? 0)+1}` : "";
    const point=layout.positions.get(node.id);
    return <GraphNode key={node.id} role="button" tabIndex={0} className={`mp-node ${imported?`mp-puzzle-node argument-node ${role==="action"?"action-node event-action-node":`${role}-node`}`:""} ${node.ownerIds?.includes(userId)?"owned":""} ${selected===node.id?"selected":""} ${focused?"discussion-focused":""} ${dimmed?"dimmed":""}`} data-node-id={node.id} data-node-role={role} style={!imported&&point?{left:point.x,top:point.y}:undefined} onPointerDown={event=>event.stopPropagation()} onClick={()=>setSelected(selected===node.id?"":node.id)} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelected(selected===node.id?"":node.id);}}}>
      {imported&&role==="action"&&<div className="event-action-art">{scene?.image_data_url||scene?.image_url ? <SceneImage scene={{...scene,image_url:scene.image_data_url||scene.image_url}}/> : <span>{scene?.title || (event ? `Scene ${Number(event.scene_index ?? event.order ?? 0)+1}` : "Scene")}</span>}</div>}{imported&&role==="action"&&meta&&<span className="piece-number">{meta}</span>}{imported&&<span className="argument-node-role">{labels[role]||"Node"}</span>}<strong>{node.label}</strong>{!imported&&<small>{node.ownerNames?.join(", ")||node.type}</small>}
    </GraphNode>;
  }
  return <div ref={root} style={{minWidth:0}} hidden={!visible} data-native-results-graph data-native-submissions><div className="board-heading"><h3>MOSAIC Board</h3><div className="mp-shared-graph-actions"><ZoomControls puzzleAttributes={false} idPrefix="reactResults" label="Results graph zoom" value={viewport.view.user} change={viewport.change}/><button type="button" className="secondary mp-highlight-guide-button" aria-expanded={guide} onClick={()=>setGuide(!guide)}>Highlight guide</button></div></div><div className="mp-graph-surface"><GraphViewport id="reactResultsGraphViewport" variant="lens" className={`mp-graph ${imported?"mp-puzzle-shared-graph":""}`} stageStyle={{...viewport.stageStyle,position:"relative"}} style={{position:"relative",width:"100%",minWidth:0,boxSizing:"border-box"}} data-native-graph-viewport {...viewport.handlers}><div className={`mp-graph-canvas ${imported?"puzzle-board argument-graph story-argument-graph mp-puzzle-graph-canvas":""} ${focus?"discussion-focus-active":""}`} data-native-graph-content data-focus-event-id={focus} style={{...viewport.contentStyle,position:"absolute",transform:`scale(${viewport.scale})`,transformOrigin:"top left","--board-width":`${natural.width}px`,"--board-height":`${natural.height}px`,"--board-zoom":1} as CSSProperties}>
    <GraphCanvas className="mp-edge-svg" viewBox={`0 0 ${natural.width} ${natural.height}`} aria-hidden="true"><defs>{[["neutral","#617189"],["correct","#126d32"],["incorrect","#b42318"]].map(([key,color])=><GraphArrow key={key} id={`${marker}-${key}`} color={color}/>)}</defs>{edges.map(edge=>{const a=layout.positions.get(edge.source),b=layout.positions.get(edge.target);const curve=imported?geometry[edge.id]:a&&b?collaborativeCurve(a,b):null;if(!curve)return null;const status=statuses.get(edge.id)||"",statusClass=status?(status==="correct"?"correct":"incorrect"):"";const focused=Boolean(focus&&([eventId(edge.source),eventId(edge.target)].includes(focus)||focusedIssues.has(edge.id))),dimmed=Boolean(focus&&!focused);return <g key={edge.id}><GraphEdge data-edge-id={edge.id} className={`mp-edge-line ${status} ${statusClass} ${edge.discussionMissing?"missing-ghost":""} ${focused?"discussion-focused":""} ${dimmed?"discussion-dimmed":""}`} d={curve.d} marker={`${marker}-${statusClass||"neutral"}`}/><text className={`mp-edge-label ${dimmed?"discussion-dimmed":""}`} x={curve.label.x} y={curve.label.y+(imported?-4:0)}>{edge.label}</text>{statusLabel(status)&&<text className={`mp-edge-score-label ${statusClass} ${dimmed?"discussion-dimmed":""}`} x={curve.label.x} y={curve.label.y+(imported?12:16)}>{statusLabel(status)}</text>}</g>;})}</GraphCanvas>
    {!game.nodes.length?<p>No visible graph nodes.</p>:imported?<><div className="story-event-grid mp-shared-puzzle-event-grid">{clusters.map(cluster=><div key={cluster.event.id} className="event-graph-cluster mp-shared-puzzle-cluster" data-event-id={cluster.event.id}>{cluster.action&&node(cluster.action,"action",cluster.event)}{cluster.args.map(entry=><div className={`argument-branch ${entry.role}-branch`} key={entry.role}>{node(entry.node!,entry.role,cluster.event)}</div>)}</div>)}</div>{loose.length>0&&<div className="mp-shared-puzzle-loose-node-list">{loose.map(item=>node(item,item.type||"concept"))}</div>}</>:game.nodes.map(item=>node(item,item.type||"concept"))}
  </div></GraphViewport><HighlightGuide idPrefix="reactResultsHighlightGuide" open={guide} close={()=>setGuide(false)}/></div></div>;
}
