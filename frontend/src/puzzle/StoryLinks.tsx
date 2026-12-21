import { eventSize } from "./eventSize";
import { lineRadius } from "./eventTarget";
import { SceneImage } from "./StoryPanel";
import { disconnect, links, release, segment, eventOf } from "./links";
import type { PuzzleModel, Snapshot, Scene, PuzzleEvent } from "./types";
import { dragOffset } from "./drop";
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
  highlighted?: Set<string>; inspect?(id: string): void;
};

export function StoryLinks({model,snapshot,gesture,zoom,sceneFor,change,editable,selectedEvent,assign,highlighted,inspect}: Props) {
  const nodes = new Map(snapshot.loosePieces.map(p => {
    const move = dragOffset(gesture,p.pieceId,null,zoom);
    return [p.pieceId,{left:parseFloat(p.left)+(move?.x || 0),top:parseFloat(p.top)+(move?.y || 0),width:210,height:96}];
  }));
  const paths = [...links(snapshot)].flatMap(([key,link]) => {
    const path = segment(nodes.get(link.a)!,nodes.get(link.b)!);
    return path ? [{key,link,path,active:gesture?.kind === "event" && gesture.over === key}] : [];
  });
  return <>
    <svg className="story-line" width="100%" height="100%" aria-hidden="true">
      {paths.map(({key,path,active}) => <g key={key}>
        <StoryLine {...path.line} active={active}/>
        <line {...path.line} stroke="transparent" strokeWidth={2*lineRadius/zoom} pointerEvents="none" data-story-link={key}/>
      </g>)}
    </svg>
    {paths.map(({key,link,path,active}) => {
    const event = model.data.events.find(e => e.id === link.eventId);
    const scene = event && sceneFor(event);
    const name = [link.a,link.b].map(id => model.pieces.find(p => p.id === id)?.value).join(" and ");
    return <div key={key} className={`story-midpoint ${active ? "over" : ""} ${event && highlighted?.has(event.id) ? "mp-move-latest" : ""}`} style={{...path.mid,...eventSize}} data-story-link={key} data-event-id={event?.id}>
        <button type="button" title={event?.trigger || "Drop an event here"} aria-label={`${event?.trigger || "Add event"} between ${name}`}
          onClick={() => selectedEvent ? assign(key) : event && inspect?.(event.id)}>
          <StoryAction scene={scene} trigger={event?.trigger || "Drop event here"}/>
        </button>
        {editable && <button type="button" aria-label={`Remove connection between ${name}`} onClick={() => change(s => disconnect(s,key))}>×</button>}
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
