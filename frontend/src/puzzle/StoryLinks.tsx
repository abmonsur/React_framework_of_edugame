import { eventSize } from "./eventSize";
import { lineRadius } from "./eventTarget";
import { SceneImage } from "./StoryPanel";
import { connect, disconnect, links, release, segment, eventOf } from "./links";
import type { PuzzleModel, Snapshot, Scene, PuzzleEvent } from "./types";
import { rectAnchor, rectCenter } from "./geometry";
import { dragOffset, spacedPiecePosition } from "./drop";
import type { Gesture } from "./usePuzzlePointer";
import "./storyLinks.css";

export function StoryAction({scene, trigger}: {scene?: Scene; trigger: string}) {
  return <>{scene?.image_url && <SceneImage scene={scene}/>}<strong title={trigger} className={trigger.length > 36 ? "long-action" : undefined}>{trigger}</strong></>;
}

export function StoryLine({active, ...line}: {
  active?: boolean; x1: number|string; y1: number|string; x2: number|string; y2: number|string;
}) {
  return <line {...line} stroke={active ? "#086047" : "#536d80"} strokeWidth={active ? 5 : 3}/>;
}

type Props = {
  model: PuzzleModel; snapshot: Snapshot; gesture: Gesture | null; zoom: number;
  sceneFor(event: PuzzleEvent): Scene | undefined;
  change(update: (s: Snapshot) => Snapshot): void;
  editable: boolean; selectedEvent: string | null; assign(key: string): void;
  selectedConnection?: string; cancelHolder?(key:string):void;
  collaborative?: boolean; highlighted?: Set<string>; inspect?(id: string): void;
};

export function StoryLinks({collaborative,selectedConnection,cancelHolder,model,snapshot,gesture,zoom,sceneFor,change,editable,selectedEvent,assign,highlighted,inspect}: Props) {
  const nodes = new Map(snapshot.loosePieces.map(p => {
    const move = dragOffset(gesture,p.pieceId,null,zoom);
    return [p.pieceId,{left:parseFloat(p.left)+(move?.x || 0),top:parseFloat(p.top)+(move?.y || 0),width:210,height:96}];
  }));
  const paths = [...links(snapshot)].flatMap(([key,link]) => {
    const path = segment(nodes.get(link.a)!,nodes.get(link.b)!);
    return path ? [{key,link,path,active:gesture?.kind === "event" && gesture.over === key}] : [];
  });
  // Old saves can have a single assignment, multiple roles or a second
  // event on the same pair. Draw those actual spokes without inventing pairs.
  const paired = new Set(paths.map(p=>p.link.eventId));
  const occupied = [...nodes.values(),...paths.map(({path})=>({
    ...eventSize,left:path.mid.left-eventSize.width/2,top:path.mid.top-eventSize.height/2,
  }))];
  const saved = collaborative ? snapshot.placedEvents.flatMap(placement=>{
    if (paired.has(placement.eventId)) return [];
    const event = model.data.events.find(e=>e.id===placement.eventId);
    const ids = new Set(snapshot.slots.filter(s=>eventOf(s)===placement.eventId).map(s=>s.pieceId));
    const ends = [...ids].flatMap(id=>nodes.get(id) || []);
    if (!event || !ends.length) return [];
    const first = ends[0];
    const position = spacedPiecePosition({
      x:parseFloat(placement.left) || first.left+first.width+30,
      y:parseFloat(placement.top) || first.top,
    }, eventSize, occupied, {width:2800,height:2800}, 12);
    const rect = {...eventSize,left:position.x,top:position.y};
    occupied.push(rect);
    return [{event,ends,center:rectCenter(rect)}];
  }) : [];
  return <>
    <svg className="story-line" width="100%" height="100%" aria-hidden="true">
      {saved.map(({event,ends,center})=><g key={event.id}>
        {ends.map((end,i)=>{
          const start = rectAnchor(end,center,0);
          return <StoryLine key={i} x1={start.x} y1={start.y} x2={center.x} y2={center.y}/>;
        })}
      </g>)}
      {paths.map(({key,path,active}) => <g key={key}>
        <StoryLine {...path.line} active={active}/>
        <line {...path.line} stroke="transparent" strokeWidth={2*lineRadius/zoom} pointerEvents="none" data-story-link={key}/>
      </g>)}
    </svg>
    {saved.map(({event,center})=><div key={event.id} className="story-midpoint" data-event-id={event.id}
      style={{...eventSize,left:center.x,top:center.y}}>
      <span className="story-action"><StoryAction scene={sceneFor(event)} trigger={event.trigger}/></span>
    </div>)}
    {paths.map(({key,link,path,active}) => {
    const event = model.data.events.find(e => e.id === link.eventId);
    const selected = !!(collaborative && editable && event && selectedConnection===event.id);
    const scene = event && sceneFor(event);
    const name = [link.a,link.b].map(id => model.pieces.find(p => p.id === id)?.value).join(" and ");
    return <div key={key} className={`story-midpoint ${active ? "over" : ""} ${event && highlighted?.has(event.id) ? "mp-move-latest" : ""}`} style={{...path.mid,...eventSize}} data-story-link={key} data-event-id={event?.id} data-selected={selected || undefined}>
        <button type="button" aria-pressed={collaborative && editable && event ? selected : undefined} title={event?.trigger || "Drop an event here"} aria-label={`${event?.trigger || "Add event"} between ${name}`}
          onClick={() => selectedEvent ? assign(key) : event && inspect?.(event.id)}>
          <StoryAction scene={scene} trigger={event?.trigger || "Drop event here"}/>
        </button>
        {editable && event && model.data.boardPieces && (!collaborative || selected) && <button className="release-event" type="button"
          aria-label={`Return ${event.trigger} to the event tray`} title="Return event to tray"
          onClick={()=>change(s=>connect(release(s,event.id),link.a,link.b))}>↩</button>}
        {editable && (!collaborative || !event || selected) && <button type="button"
          className={selected ? "remove-connection" : undefined}
          title={selected ? "Remove connection and pass turn" : undefined}
          aria-label={collaborative && !event ? `Cancel connection between ${name}` : `Remove connection between ${name}`}
          onClick={() => !event && cancelHolder ? cancelHolder(key) : change(s=>disconnect(s,key))}>×</button>}
      </div>;
  })}</>;
}

// Never guess pairs for incomplete or multi-argument saves. Keep their slots intact.
export function SavedConnections({model,snapshot,change,editable}: Pick<Props,"model"|"snapshot"|"change"|"editable">) {
  const paired = new Set([...links(snapshot).values()].map(link => link.eventId));
  const older = model.data.events.filter(e => !paired.has(e.id) && snapshot.slots.some(s => eventOf(s) === e.id));
  if (!older.length) return null;
  return <details><summary>Earlier connections ({older.length})</summary>
    {older.map(e => <p key={e.id}>{e.trigger} · {snapshot.slots.filter(s => eventOf(s) === e.id).map(s => model.pieces.find(p => p.id === s.pieceId)?.value).join(", ")}
      {editable && <button type="button" onClick={() => change(s => release(s,e.id))}>Release event</button>}</p>)}
  </details>;
}
