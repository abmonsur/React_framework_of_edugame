import { useMemo, useRef, useState, type ReactNode } from "react";
import { useSession } from "../state/session";
import { ArgumentValue } from "../puzzle/ArgumentCard";
import { GraphViewport, ZoomControls } from "../puzzle/GraphViewport";
import { StoryAction } from "../puzzle/StoryLinks";
import { usePuzzleImages } from "../puzzle/usePuzzleImages";
import type { Rect } from "../puzzle/geometry";
import type { PuzzleData } from "../puzzle/types";
import { useSubmissionReference } from "./context";
import { type aggregate, type Connection, type Student } from "./allConnections";
import { layoutConnections } from "./allLayout";
import { useGraphViewport } from "./useGraphViewport";
import type { SubmittedEvent } from "./types";
import "./allSubmissions.css";

export function Name({student}: {student:Student}) {
  return <span className="all-name"><i style={{backgroundColor:student.color}}/>{student.name}</span>;
}

type Route = {line: {x1:number; y1:number; x2:number; y2:number}; label: {width:number; height:number}};

export function ConnectionStroke({route, students, selected, parallelNodes}: {
  route: Route; students: Student[]; selected: boolean; parallelNodes?: [Rect, Rect];
}) {
  const {line, label} = route;
  if (students.length === 1) return <line {...line} stroke={students[0].color} strokeWidth={selected ? 6 : 3}/>;

  const dx = line.x2-line.x1, dy = line.y2-line.y1;
  const length = Math.hypot(dx,dy);
  if (!length || !students.length) return null;
  const ux = dx/length, uy = dy/length;
  if (parallelNodes) {
    // Cap the bundle at 32 board pixels and keep a gap even when selected.
    const spacing = Math.min(6, 32 / (students.length - 1));
    const width = Math.min(selected ? 5 : 3, spacing * (selected ? 0.9 : 0.7));
    // A shifted diagonal may miss the original corner. Extend under the opaque
    // nodes equally on both ends, retaining the original route midpoint.
    const depths = parallelNodes.map(r =>
      (r.left + r.width/2 - line.x1)*ux + (r.top + r.height/2 - line.y1)*uy);
    const inset = dx && dy ? Math.min(-Math.min(...depths), Math.max(...depths)-length) : 0;
    return students.map((student, i) => {
      const offset = (i - (students.length - 1)/2) * spacing;
      const x = line.x1 - uy*offset, y = line.y1 + ux*offset;
      return <line key={student.id} x1={x - inset*ux} y1={y - inset*uy}
        x2={x + (length+inset)*ux} y2={y + (length+inset)*uy} stroke={student.color} strokeWidth={width}/>;
    });
  }

  // Event and Source lenses retain the color cycle across both exposed segments.
  const covered = Math.min(label.width/Math.abs(ux), label.height/Math.abs(uy));
  const exposed = (length-covered)/2;
  const spacing = 11;
  const perSide = Math.max(1, Math.floor(exposed/spacing));
  const inset = (exposed-(perSide-1)*spacing)/2;
  if (exposed <= 0) return null;
  return Array.from({length:2*perSide}, (_,i) => {
    const distance = inset + (i%perSide)*spacing + (i>=perSide ? exposed+covered : 0);
    return <circle key={i} cx={line.x1+ux*distance} cy={line.y1+uy*distance}
      r={selected ? 4 : 3} fill={students[i%students.length].color}/>;
  });
}

export function ConnectionBoard({graph, visible, events, identity, count, className, zoomLabel, controls, parallel = true}: {
  graph: ReturnType<typeof aggregate>;
  visible: Connection[];
  events: SubmittedEvent[];
  identity: string;
  count: number;
  className: string;
  zoomLabel: string;
  parallel?: boolean;
  controls?: (clearSelection: () => void, fit: () => void) => ReactNode;
}) {
  const {game} = useSession();
  const reference = useSubmissionReference();
  const puzzle = game?.puzzleData as PuzzleData | undefined;
  const scenes = usePuzzleImages(puzzle?.scenes || []);
  const layout = useMemo(() => layoutConnections(graph.edges),[graph]);
  const [detail,setDetail] = useState("");
  const ids = new Set(visible.flatMap(e => [e.a,e.b]));
  const selected = visible.find(e => e.id===detail);
  const root = useRef<HTMLDivElement>(null);
  // Keep the original coordinates when filtering. Explicit fit can crop
  // the empty margins without rearranging the remaining nodes or lanes.
  const [fitSelection,setFitSelection] = useState(false);
  const bounds = useMemo(() => {
    if (!fitSelection || !visible.length) return {...layout,left:0,top:0};
    const rects = visible.flatMap(e => [layout.nodes.get(e.a)!,layout.nodes.get(e.b)!,layout.paths.get(e.id)!.label]);
    const left = Math.min(...rects.map(r => r.left))-40;
    const top = Math.min(...rects.map(r => r.top))-40;
    return {left,top,width:Math.max(...rects.map(r => r.left+r.width))+40-left,
      height:Math.max(...rects.map(r => r.top+r.height))+40-top};
  },[fitSelection,visible,layout]);
  const viewport = useGraphViewport(root,identity+":pairs","aggregate",bounds,bounds);
  const nodeName = (id:string) => {
    const value = graph.nodes.get(id);
    return value && value !== id ? value : reference.nodeLabel(id);
  };
  const eventMap = new Map(events.map(e => [e.id,e]));
  const action = (id:string) => eventMap.get(id)?.trigger || graph.actions.get(id) || id;
  function clearSelection() { setFitSelection(false); setDetail(""); }
  return <div ref={root} className={className+" all-board"} data-native-submissions={controls ? true : undefined}
    onKeyDown={e => {if (e.key==="Escape") setDetail("");}}>
    {controls?.(clearSelection, viewport.fitToView)}
    <div className="all-controls all-toolbar">
      <span role="status">{controls ? `${visible.length} of ${graph.edges.length} connections · ${count} students selected` : `${visible.length} unique connection${visible.length === 1 ? "" : "s"}`}</span>
      <button className="secondary" onClick={()=>{setFitSelection(true);viewport.fitToView();}}>Fit to View</button>
      <ZoomControls variant="lens" label={zoomLabel} value={viewport.view.user} change={viewport.change}/>
    </div>
    {selected && <div className="all-controls all-details" role="region" aria-label="Connection details">
      <strong>{nodeName(selected.a)} — {action(selected.eventId)} — {nodeName(selected.b)}</strong>
      {!controls && <span>{eventMap.get(selected.eventId)?.source_text || eventMap.get(selected.eventId)?.description}</span>}
      <span>Submitted by {selected.count} of {count} {controls ? "selected students" : "students"}</span>
      {selected.students.map(s => <Name key={s.id} student={s}/>)}
      <button className="secondary" onClick={()=>setDetail("")}>Close</button>
    </div>}
    <div className="all-surface">
      {!visible.length && <div className="all-empty">{graph.edges.length ? "No connections match these filters." : "No complete connections submitted yet."}</div>}
      <GraphViewport variant="lens" className={viewport.panning ? "panning" : ""} data-native-graph-viewport stageStyle={viewport.stageStyle} {...viewport.handlers}>
        <div data-native-graph-content data-story-pairs className="initial-proposal-grid all-canvas" style={viewport.contentStyle}>
          <div style={{position:"absolute",left:-bounds.left,top:-bounds.top,width:layout.width,height:layout.height}}>
          <svg className="story-line" width="100%" height="100%">
            {visible.map(edge => {
              const route = layout.paths.get(edge.id)!;
              return <g key={edge.id} onPointerDown={e=>e.stopPropagation()} onClick={()=>setDetail(edge.id)} data-connection-id={edge.id}>
                <ConnectionStroke route={route} students={edge.students} selected={detail===edge.id}
                  parallelNodes={parallel ? [layout.nodes.get(edge.a)!, layout.nodes.get(edge.b)!] : undefined}/>
                <line {...route.line} stroke="transparent" strokeWidth={parallel ? Math.max(18/viewport.scale, Math.min(32, (edge.count-1)*6)+6) : 18/viewport.scale} pointerEvents="stroke">
                  <title>{edge.students.map(s=>s.name).join(", ")}</title>
                </line>
              </g>;
            })}
          </svg>
          {[...ids].map(id => <div key={id} className="argument-piece argument-node board-piece connected-piece" data-argument-id={id}
            style={layout.nodes.get(id)} title={nodeName(id)}><ArgumentValue value={nodeName(id)}/></div>)}
          {visible.map(edge => {
            const event = eventMap.get(edge.eventId);
            const sceneIndex = puzzle?.events.find(e=>e.id===edge.eventId)?.scene_index ?? (event && (reference.scene(event)?.order ?? event.order));
            const scene = sceneIndex == null ? undefined : scenes.find(s=>s.order===sceneIndex) || scenes[sceneIndex];
            const names = edge.students.map(s=>s.name).join(", ");
            const full = `${nodeName(edge.a)} — ${action(edge.eventId)} — ${nodeName(edge.b)}. Submitted by ${names} (${edge.count} of ${count})`;
            return <button key={edge.id} className="story-midpoint all-event" data-event-id={edge.eventId} style={layout.paths.get(edge.id)!.label}
              title={full} aria-label={full} aria-pressed={detail===edge.id} onClick={()=>setDetail(detail===edge.id ? "" : edge.id)}>
              <span className="story-action"><StoryAction trigger={action(edge.eventId)} scene={scene}/></span>
              <span className="all-credit">{edge.students.slice(0,2).map(s=><Name key={s.id} student={s}/>)}
                {edge.count>2 && <span>+{edge.count-2} more</span>}
              </span>
              <small>{edge.count} of {count} students</small>
            </button>;
          })}
          </div>
        </div>
      </GraphViewport>
    </div>
    {graph.incomplete>0 && <small>{graph.incomplete} incomplete event assignments have no second endpoint and are excluded from connection totals.</small>}
  </div>;
}
