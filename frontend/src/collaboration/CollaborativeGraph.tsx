import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { GraphCanvas } from "../puzzle/GraphCanvas";
import { GraphViewport, ZoomControls } from "../puzzle/GraphViewport";
import { EventCluster, ArgumentTarget } from "../puzzle/EventCluster";
import { ArgumentCard } from "../puzzle/ArgumentCard";
import { EventCard } from "../puzzle/StoryPanel";
import { DragPreview } from "../puzzle/DragPreview";
import { usePuzzleImages } from "../puzzle/usePuzzleImages";
import { usePuzzleViewport } from "../puzzle/usePuzzleViewport";
import { TRAY, usePuzzlePointer } from "../puzzle/usePuzzlePointer";
import { place, relation } from "../puzzle/model";
import { dragKey, dragOffset, dropPiece } from "../puzzle/drop";
import { actualZoom } from "../puzzle/viewport";
import { affectedEvents, latestMove } from "./model";
import type { PuzzleModel, Argument } from "../puzzle/types";
import type { CollaborationGame } from "./types";
import type { Construction } from "./useConstruction";

export function CollaborativeGraph({ game, model, controller, identity, visible, children, selectNode, guide }: { game: CollaborationGame; model: PuzzleModel; controller: Construction; identity: string; visible: boolean; children: React.ReactNode; guide: React.ReactNode; selectNode(id: string): void }) {
  const root = useRef<HTMLDivElement>(null);
  const [eventsCollapsed,setEventsCollapsed] = useState(false); const [argumentsCollapsed,setArgumentsCollapsed] = useState(false);
  const [interacting,setInteracting] = useState(false);
  const scenes = usePuzzleImages(model.data.scenes || []);
  const sceneFor = (event: typeof model.data.events[number]) => scenes.find(scene => scene.order === event.scene_index) || scenes[event.scene_index];
  const interaction = (active: boolean) => { setInteracting(active); controller.interaction(active); };
  const zoom = () => actualZoom(viewport.fit, viewport.user);
  const pointer = usePuzzlePointer(root,controller.canEdit || interacting, gesture => {
    if (gesture.kind === "piece") controller.change(snapshot => dropPiece(model,snapshot,gesture,root.current?.querySelector<HTMLElement>("[data-puzzle-board]"),zoom()));
    else controller.change(snapshot => place(model,snapshot,gesture.id,gesture.over!,true));
  }, active => { if (viewport.api.current?.interaction(active) === false) return false; interaction(active); return true; });
  const connector = pointer.gesture?.kind === "connector" ? { argumentId: pointer.gesture.id, x: pointer.gesture.x, y: pointer.gesture.y } : null;
  const returningPiece = pointer.gesture?.kind === "piece" && pointer.gesture.over === TRAY;
  const dragging = dragKey(pointer.gesture); const changed = useMemo(() => [controller.snapshot, dragging], [controller.snapshot, dragging]);
  const viewport = usePuzzleViewport(root,identity,false,changed,connector,visible,interaction,"collaborative");
  useEffect(() => { if (!visible) pointer.cancel(); }, [visible]);
  useEffect(() => { if (!controller.canEdit && pointer.keyboardConnector) pointer.cancel(); }, [controller.canEdit, pointer.keyboardConnector]);
  const snapshot = controller.snapshot;
  const placed = new Set(snapshot.slots.filter(slot => slot.mode === "placed").map(slot => slot.pieceId));
  const ordered = snapshot.placedEvents.map(entry => model.data.events.find(event => event.id === entry.eventId)!).filter(Boolean);
  const geometry = new Map(viewport.geometry.edges.map(edge => [edge.id,edge]));
  const marker = `collaborative-arrow-${game.id.replace(/[^a-z0-9]/gi,"")}`;
  const latest = latestMove(game); const highlighted = affectedEvents(game,latest);
  const selected = Boolean(pointer.selected && controller.canEdit);
  function card(piece: Argument, position?: { left: string; top: string }, slotId?: string) {
    const offset = position ? dragOffset(pointer.gesture, piece.id, null, zoom()) : slotId ? dragOffset(pointer.gesture, piece.id, slotId, zoom()) : undefined;
    return <ArgumentCard key={piece.id} argument={piece} enabled={controller.canEdit} selected={pointer.selected === piece.id} moving={pointer.gesture?.kind === "piece" && pointer.gesture.id === piece.id && !pointer.gesture.fromBoard} offset={offset} connected={snapshot.slots.some(slot => slot.mode === "connected" && slot.pieceId === piece.id)} highlighted={pointer.gesture?.kind === "connector" && pointer.gesture.over === piece.id} loose={position} start={event => pointer.start(event,"piece",piece.id)} select={() => { if (controller.canEdit) pointer.select(piece.id); }}/>;
  }
  const sortedEvents = [...model.data.events].sort((a,b) => `${a.trigger} ${a.description || ""}`.localeCompare(`${b.trigger} ${b.description || ""}`,undefined,{sensitivity:"base",numeric:true}));
  return <div ref={root} data-native-puzzle="true" data-native-collaboration="true" {...pointer.handlers} onClick={event => {
    const target = event.target as Element;
    if (target.closest("button,.dropzone,.argument-edge-label")) return;
    const action = target.closest(".event-action-node");
    const cluster = action?.closest<HTMLElement>("[data-event-id]");
    if (cluster?.dataset.eventId) selectNode(`${cluster.dataset.eventId}:action`);
  }}>
    <div className={`puzzle-layout mp-shared-puzzle-layout mp-shared-puzzle-live initial-proposal-grid ${controller.canEdit ? "" : "puzzle-readonly"} ${eventsCollapsed ? "puzzle-events-collapsed" : ""} ${argumentsCollapsed ? "puzzle-arguments-collapsed" : ""}`}>
      <aside className={`puzzle-side-column puzzle-event-column ${eventsCollapsed ? "is-collapsed" : ""}`}><div className="puzzle-side-heading"><h3 className="subhead">Events</h3><button className="secondary icon-button puzzle-panel-toggle" aria-label={eventsCollapsed ? "Show events panel" : "Hide events panel"} aria-expanded={!eventsCollapsed} onClick={() => setEventsCollapsed(!eventsCollapsed)}><span className="puzzle-panel-toggle-icon">{eventsCollapsed ? "→" : "←"}</span></button></div><div className="puzzle-grid-instruction"><span className="instruction-icon">＋</span><div><strong>Choose an event</strong><p>Click an event to add it below the existing events in your story graph. Scroll down to view and connect arguments to newly added events.</p></div></div><div id="reactSharedEventColumn" className="puzzle-column-list" hidden={eventsCollapsed}>{sortedEvents.filter(event => !ordered.includes(event)).map(event => <EventCard key={event.id} event={event} scene={sceneFor(event)} enabled={controller.canEdit} add={() => controller.change(value => ({ ...value, placedEvents: [...value.placedEvents,{ eventId: event.id, left: "", top: "" }] }))}/>)}</div></aside>
      <div className="puzzle-board-area mp-shared-puzzle-board-area"><div className="board-heading"><h3 className="subhead">MOSAIC Board</h3><div className="mp-shared-graph-actions"><ZoomControls idPrefix="reactShared" label="Collaborative board zoom" value={viewport.user} change={viewport.zoomUser}/>{children}</div></div>
        <div className="mp-graph-surface"><GraphViewport id="reactSharedGraphViewport" className="mp-graph mp-puzzle-shared-graph" stageStyle={viewport.stageStyle} {...viewport.panHandlers} onScroll={event => viewport.scrolled(event.currentTarget)}>
          <div id="reactSharedPuzzleBoard" data-puzzle-board data-fit-scale={viewport.fit} data-user-zoom={viewport.user} data-max-scale="1.5" className={`puzzle-board argument-graph story-argument-graph initial-proposal-grid ${controller.canEdit ? "" : "puzzle-board-readonly"}`} style={viewport.boardStyle}>
            <GraphCanvas arguments={model.arguments} geometry={viewport.geometry} marker={marker} connect={(event,id) => pointer.start(event,"connector",id)}/>
            <div className="story-grid-feedback" role="status">{selected ? "Select a target to connect this argument. Escape cancels." : pointer.feedback}</div>
            <div className="story-event-grid" style={{ "--event-grid-rows": Math.max(1,model.data.events.length) } as CSSProperties}>{model.data.events.map((_,index) => { const event = ordered[index]; return <div key={index} className={`story-event-cell ${event && highlighted.has(event.id) ? "mp-move-latest" : ""}`} data-latest-move={event && highlighted.has(event.id) ? latest?.sequence : undefined}>{event && <EventCluster event={event} number={model.data.events.findIndex(entry => entry.id === event.id)+1} scene={sceneFor(event)} solution={false}>
              {model.arguments.filter(arg => arg.eventId === event.id).map(arg => { const slot = snapshot.slots.find(entry => entry.slotId === arg.id); const piece = slot?.mode === "placed" ? model.pieces.find(entry => entry.id === slot.pieceId) : undefined; return <ArgumentTarget key={arg.id} argument={arg} solution={false} selected={selected} over={pointer.gesture?.kind === "piece" && pointer.gesture.moved && pointer.gesture.over === arg.id} connected={slot?.mode === "connected" ? slot.pieceId : undefined} place={() => { if (controller.canEdit && pointer.selected) { controller.change(value => place(model,value,arg.id,pointer.selected!)); pointer.select(null); } }}>{piece && card(piece,undefined,arg.id)}</ArgumentTarget>; })}
            </EventCluster>}</div>; })}</div>
            <div className="argument-piece-layer">{snapshot.loosePieces.map(entry => { const piece = model.pieces.find(item => item.id === entry.pieceId); return piece && !placed.has(piece.id) ? card(piece,entry) : null; })}</div>
            {model.arguments.filter(arg => ordered.some(event => event.id === arg.eventId)).map(arg => { const edge = geometry.get(arg.id); const slot = snapshot.slots.find(entry => entry.slotId === arg.id); return <Fragment key={arg.id}><span className={`argument-edge-label ${arg.role}-edge-label`} data-edge-id={arg.id} data-event-id={arg.eventId} style={edge ? { left: edge.label.x, top: edge.label.y } : undefined} role={controller.canEdit ? "button" : undefined} tabIndex={controller.canEdit ? 0 : undefined} aria-label={`Connect ${arg.label} relation to an argument card`} aria-pressed={controller.canEdit ? pointer.keyboardConnector === arg.id : undefined} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); pointer.beginConnector(arg.id); } }} onPointerDown={event => pointer.start(event,"connector",arg.id)}>{model.data.argumentModelVersion === 2 ? "Connect" : relation(arg.role)}</span>{controller.canEdit && <button className="disconnect-connection-button" data-argument-id={arg.id} hidden={!slot} style={edge ? { left: edge.end.x, top: edge.end.y } : undefined} aria-label={`Disconnect ${arg.label}`} onClick={() => controller.change(value => ({ ...value, slots: value.slots.filter(entry => entry.slotId !== arg.id) }))}>×</button>}</Fragment>; })}
          </div>
        </GraphViewport>{guide}</div>
      </div>
      <aside className={`puzzle-side-column puzzle-argument-column ${argumentsCollapsed ? "is-collapsed" : ""} ${returningPiece ? "piece-return-target" : ""}`}><div className="puzzle-side-heading"><h3 className="subhead">Arguments</h3><button className="secondary icon-button puzzle-panel-toggle" aria-label={argumentsCollapsed ? "Show arguments panel" : "Hide arguments panel"} aria-expanded={!argumentsCollapsed} onClick={() => setArgumentsCollapsed(!argumentsCollapsed)}><span className="puzzle-panel-toggle-icon">{argumentsCollapsed ? "←" : "→"}</span></button></div><div className="puzzle-grid-instruction"><span className="instruction-icon">↗</span><div><strong>Connect the pieces</strong><p>Drag a piece onto the board to use it, or drag it back here to remove it.</p></div></div><div id="reactSharedArgumentColumn" className="puzzle-column-list" hidden={argumentsCollapsed}>{model.pieces.filter(piece => !placed.has(piece.id) && !snapshot.loosePieces.some(entry => entry.pieceId === piece.id)).map(piece => card(piece))}</div></aside>
    </div><DragPreview root={root} gesture={pointer.gesture} label={model.pieces.find(piece => piece.id === pointer.gesture?.id)?.value || ""}/>
  </div>;
}
