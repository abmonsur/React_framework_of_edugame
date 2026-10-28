import { useId, useRef } from "react";
import { GraphCanvas, GraphEdge, GraphArrow } from "../puzzle/GraphCanvas";
import { GraphNode } from "../puzzle/GraphNode";
import { SceneImage } from "../puzzle/StoryPanel";
import { relation } from "../puzzle/model";
import type { PuzzleModel, PuzzleEvent, Scene } from "../puzzle/types";
import { useResultsGeometry } from "./useResultsGeometry";
function ReviewEvent({event,scene,model,open}:{event:PuzzleEvent;scene?:Scene;model:PuzzleModel;open:boolean}) {
  const root=useRef<HTMLDivElement>(null),marker=useId().replace(/[^a-z0-9]/gi,"");
  const args=model.arguments.filter(arg=>arg.eventId===event.id&&arg.role!=="action");
  const edges=args.map(arg=>({id:arg.id,source:`${event.id}:action`,target:arg.id,label:relation(arg.role)}));
  const geometry=useResultsGeometry(root,1,edges,JSON.stringify([event,args,open]));
  return <article className="event-puzzle-card" data-order={event.order}><div className="piece-art">{scene?.image_url ? <SceneImage scene={scene}/> : <span>{scene?.title || `Scene ${event.scene_index+1}`}</span>}</div><div className="event-puzzle-body"><h3>{event.description}</h3><div ref={root}><div className="argument-graph" data-native-graph-content>
    <GraphCanvas className="argument-edges" aria-hidden="true"><defs><GraphArrow id={marker} color="#617189"/></defs>{args.map(arg=><GraphEdge key={arg.id} argument={arg} d={geometry[arg.id]?.d || ""} marker={marker}/>)}</GraphCanvas>
    <GraphNode className="argument-node action-node" data-node-id={`${event.id}:action`} data-node-role="action"><span className="argument-node-role">Action</span><strong>{event.trigger}</strong></GraphNode>
    {args.map(arg=><div key={arg.id} className={`argument-branch ${arg.role}-branch`}><GraphNode className={`argument-node ${arg.role}-node`} data-node-id={arg.id} data-node-role={arg.role}><span className="argument-node-role">{arg.label}</span><strong>{arg.value}</strong></GraphNode></div>)}
    {args.map(arg=><span key={arg.id} className={`argument-edge-label ${arg.role}-edge-label`} data-edge-role={arg.role} style={geometry[arg.id]?{left:geometry[arg.id].label.x,top:geometry[arg.id].label.y}:undefined}>{relation(arg.role)}</span>)}
    <div className="argument-piece-layer"/>
  </div></div></div></article>;
}
export function SolutionReview({model,scenes,open}:{model:PuzzleModel;scenes:Scene[];open:boolean}) {
  return <section hidden={!open} data-native-solution-review data-native-submissions><div className="section-heading"><h2>Study the complete graph</h2></div><div className="review-timeline">{model.data.events.map(event=><ReviewEvent key={event.id} event={event} scene={scenes.find(scene=>scene.order===event.scene_index)||scenes[event.scene_index]} model={model} open={open}/>)}</div></section>;
}
