import { StoryLinks } from "../puzzle/StoryLinks";
import { useStoryPointer } from "../puzzle/useStoryPointer";
import { eventOf } from "../puzzle/links";
import { useEffect, useMemo, useRef, useState } from "react";
import { GraphViewport, ZoomControls } from "../puzzle/GraphViewport";
import { ArgumentCard } from "../puzzle/ArgumentCard";
import { EventCard } from "../puzzle/StoryPanel";
import { DragPreview } from "../puzzle/DragPreview";
import { usePuzzleImages } from "../puzzle/usePuzzleImages";
import { usePuzzleViewport } from "../puzzle/usePuzzleViewport";
import { TRAY } from "../puzzle/usePuzzlePointer";
import { dragKey, dragOffset } from "../puzzle/drop";
import { actualZoom } from "../puzzle/viewport";
import { affectedEvents, latestMove } from "./model";
import type { PuzzleModel, Argument } from "../puzzle/types";
import type { CollaborationGame } from "./types";
import type { Construction } from "./useConstruction";

// Non-imported games have no event library. Let the active player supply
// a label from the reading without using any labels from the answer key.
function NewEvent({controller}: {controller: Construction}) {
  const [name,setName]=useState("");
  return <form onSubmit={e=>{
    e.preventDefault();
    if (!name.trim()) return;
    const event={id:"custom-"+crypto.randomUUID(),trigger:name.trim()};
    controller.change(s=>({...s,customEvents:[...s.customEvents || [],event]}));
    setName("");
  }}>
    <label>Event name<input maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
    <button disabled={!name.trim()}>Add to tray</button>
  </form>;
}

export function CollaborativeGraph({ game, model, controller, identity, visible, children, selectNode, guide }: { game: CollaborationGame; model: PuzzleModel; controller: Construction; identity: string; visible: boolean; children: React.ReactNode; guide: React.ReactNode; selectNode(id: string): void }) {
  const root = useRef<HTMLDivElement>(null);
  const [eventsCollapsed,setEventsCollapsed] = useState(false); const [argumentsCollapsed,setArgumentsCollapsed] = useState(false);
  const [selectedConnection,selectConnection] = useState("");
  const [interacting,setInteracting] = useState(false);
  const scenes = usePuzzleImages(model.data.scenes || []);
  const sceneFor = (event: typeof model.data.events[number]) => scenes.find(scene => scene.order === event.scene_index) || scenes[event.scene_index];
  const interaction = (active: boolean) => { setInteracting(active); controller.interaction(active); };
  const zoom = () => actualZoom(viewport.fit, viewport.user);
  const pointer = useStoryPointer(root,controller.canEdit || interacting,model,controller.change,zoom, active => { if (viewport.api.current?.interaction(active) === false) return false; interaction(active); return true; });
  const connector = pointer.gesture?.kind === "connector" ? { argumentId: pointer.gesture.id, x: pointer.gesture.x, y: pointer.gesture.y } : null;
  const returningPiece = pointer.gesture?.kind === "piece" && pointer.gesture.over === TRAY;
  const dragging = dragKey(pointer.gesture); const changed = useMemo(() => [controller.snapshot, dragging], [controller.snapshot, dragging]);
  const viewport = usePuzzleViewport(root,identity,false,changed,connector,visible,interaction,"collaborative");
  useEffect(() => { if (!visible) pointer.cancel(); }, [visible]);
  useEffect(() => {
    selectConnection("");
  },[visible,controller.canEdit,controller.snapshot]);
  const snapshot = controller.snapshot;
  const placed = new Set(snapshot.slots.filter(slot => slot.mode === "placed").map(slot => slot.pieceId));
  const latest = game.correctionBoard ? undefined : latestMove(game); const highlighted = affectedEvents(game,latest);
  const selected = Boolean(pointer.selected && controller.canEdit);
  function card(piece: Argument, position?: { left: string; top: string }, slotId?: string) {
    const offset = position ? dragOffset(pointer.gesture, piece.id, null, zoom()) : slotId ? dragOffset(pointer.gesture, piece.id, slotId, zoom()) : undefined;
    return <ArgumentCard key={piece.id} argument={piece} enabled={controller.canEdit} selected={pointer.selected === piece.id} moving={pointer.gesture?.kind === "piece" && pointer.gesture.id === piece.id && !pointer.gesture.fromBoard} offset={offset} connected={snapshot.slots.some(slot => slot.mode === "connected" && slot.pieceId === piece.id)} highlighted={pointer.gesture?.kind === "connector" && pointer.gesture.over === piece.id} loose={position} start={event => pointer.start(event,"piece",piece.id)} select={() => { if (controller.canEdit && position) pointer.select(piece.id); }}/>;
  }
  const sortedEvents = [...model.data.events].sort((a,b) => `${a.trigger} ${a.description || ""}`.localeCompare(`${b.trigger} ${b.description || ""}`,undefined,{sensitivity:"base",numeric:true}));
  return <div ref={root} data-native-puzzle="true" data-native-collaboration="true" data-piece-relations="false" {...pointer.handlers}
    onKeyDownCapture={e=>{if (e.key==="Escape") selectConnection("");}}
    onPointerDownCapture={e=>{if (!(e.target as Element).closest(".story-midpoint")) selectConnection("");}}>
    <div className={`puzzle-layout mp-shared-puzzle-layout mp-shared-puzzle-live initial-proposal-grid ${controller.canEdit ? "" : "puzzle-readonly"} ${eventsCollapsed ? "puzzle-events-collapsed" : ""} ${argumentsCollapsed ? "puzzle-arguments-collapsed" : ""}`}>
      <aside className={`puzzle-side-column puzzle-event-column ${eventsCollapsed ? "is-collapsed" : ""}`}><div className="puzzle-side-heading"><h3 className="subhead">Events</h3><button className="secondary icon-button puzzle-panel-toggle" aria-label={eventsCollapsed ? "Show events panel" : "Hide events panel"} aria-expanded={!eventsCollapsed} onClick={() => setEventsCollapsed(!eventsCollapsed)}><span className="puzzle-panel-toggle-icon">{eventsCollapsed ? "→" : "←"}</span></button></div><div className="puzzle-grid-instruction"><span className="instruction-icon">＋</span><div><strong>Choose an event</strong><p>Drag an event onto a line to complete it. Select a circle and click × to remove its connection. Either action passes the turn.</p></div></div>{game.correctionBoard?.generic && controller.canEdit && <NewEvent controller={controller}/>}<div id="reactSharedEventColumn" className="puzzle-column-list" hidden={eventsCollapsed}>{sortedEvents.filter(event => !snapshot.slots.some(slot => eventOf(slot) === event.id)).map(event => <EventCard key={event.id} event={event} scene={sceneFor(event)} enabled={controller.canEdit} start={e => pointer.start(e,"event",event.id)} add={() => pointer.selectEvent(event.id)}/>)}</div></aside>
      <div className="puzzle-board-area mp-shared-puzzle-board-area"><div className="board-heading"><h3 className="subhead">MOSAIC Board</h3><div className="mp-shared-graph-actions"><ZoomControls idPrefix="reactShared" label="Collaborative board zoom" value={viewport.user} change={viewport.zoomUser}/>{children}</div></div>
        <div className="mp-graph-surface"><GraphViewport id="reactSharedGraphViewport" className="mp-graph mp-puzzle-shared-graph" stageStyle={viewport.stageStyle} {...viewport.panHandlers} onScroll={event => viewport.scrolled(event.currentTarget)}>
          <div id="reactSharedPuzzleBoard" data-story-pairs={true} data-puzzle-board data-fit-scale={viewport.fit} data-user-zoom={viewport.user} data-max-scale="1.5" className={`puzzle-board argument-graph story-argument-graph initial-proposal-grid ${controller.canEdit ? "" : "puzzle-board-readonly"}`} style={viewport.boardStyle}>
            <div className="story-grid-feedback" role="status">{selected ? "Select another node. Escape cancels." : pointer.selectedEvent ? "Choose a connection." : ""}</div>
            <StoryLinks collaborative selectedConnection={selectedConnection} cancelHolder={controller.cancel} model={model} snapshot={snapshot} change={controller.change} editable={controller.canEdit} gesture={pointer.gesture} zoom={zoom()} sceneFor={sceneFor} selectedEvent={pointer.selectedEvent} assign={pointer.assign} highlighted={highlighted} inspect={id => {
              if (controller.canEdit) selectConnection(current=>current===id ? "" : id);
              selectNode(id+":action");
            }}/>
            <div className="argument-piece-layer">{snapshot.loosePieces.map(entry => { const piece = model.pieces.find(item => item.id === entry.pieceId); return piece && !placed.has(piece.id) ? card(piece,entry) : null; })}</div>
          </div>
        </GraphViewport>{guide}</div>
      </div>
      <aside className={`puzzle-side-column puzzle-argument-column ${argumentsCollapsed ? "is-collapsed" : ""} ${returningPiece ? "piece-return-target" : ""}`}><div className="puzzle-side-heading"><h3 className="subhead">Arguments</h3><button className="secondary icon-button puzzle-panel-toggle" aria-label={argumentsCollapsed ? "Show arguments panel" : "Hide arguments panel"} aria-expanded={!argumentsCollapsed} onClick={() => setArgumentsCollapsed(!argumentsCollapsed)}><span className="puzzle-panel-toggle-icon">{argumentsCollapsed ? "←" : "→"}</span></button></div><div className="puzzle-grid-instruction"><span className="instruction-icon">↗</span><div><strong>Connect the pieces</strong><p>Drag a piece onto the board to use it, or drag it back here to remove it.</p></div></div><div id="reactSharedArgumentColumn" className="puzzle-column-list" hidden={argumentsCollapsed}>{model.pieces.filter(piece => !placed.has(piece.id) && !snapshot.loosePieces.some(entry => entry.pieceId === piece.id)).map(piece => card(piece))}</div></aside>
    </div><DragPreview root={root} gesture={pointer.gesture} label={model.data.events.find(e => e.id === pointer.gesture?.id)?.trigger || model.pieces.find(piece => piece.id === pointer.gesture?.id)?.value || ""}/>
  </div>;
}
