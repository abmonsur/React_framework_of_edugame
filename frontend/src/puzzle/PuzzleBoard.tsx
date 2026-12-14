import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useSession } from "../state/session";
import { useAction } from "../hooks/useAction";
import { SolutionReview } from "../results/SolutionReview";
import { GraphCanvas } from "./GraphCanvas";
import { GraphViewport, ZoomControls } from "./GraphViewport";
import { ArgumentCard } from "./ArgumentCard";
import { ArgumentTarget, EventCluster } from "./EventCluster";
import { FreeGraphEvent } from "./FreeGraphEvent";
import { StoryEvidence } from "./StoryEvidence";
import { connectionId, evidenceReadiness } from "./evidence";
import { dragKey, dragOffset, dropEvent, dropPiece, eventDragOffset } from "./drop";
import { actualZoom } from "./viewport";
import { StoryPanel, Storyboard, EventCard, EdgePieceCard } from "./StoryPanel";
import { DragPreview } from "./DragPreview";
import { defaultEventPosition, describePuzzle, place, buildProposal, normalizeSnapshot, relabelConnection } from "./model";
import { usePuzzleDraft } from "./usePuzzleDraft";
import { EDGE, TRAY, usePuzzlePointer } from "./usePuzzlePointer";
import { usePuzzleImages } from "./usePuzzleImages";
import { usePuzzleViewport } from "./usePuzzleViewport";
import type { Argument, PuzzleData, PuzzleModel } from "./types";

export function PuzzleProgress({ status, error, retry }: { status: string; error: string; retry(): void }) { return <div className="puzzle-submit-status" role="status" aria-live="polite"><span>{status}</span>{error && <><p className="status-line error" role="alert">{error}</p><button className="secondary" onClick={retry}>Retry save</button></>}</div>; }
export function PuzzleBoard({ model, solution }: { model: PuzzleModel; solution: boolean }) {
  const { user, token, game, activeTab, api, submitPuzzle, registerPuzzle } = useSession(); const { pathname } = useLocation();
  const root = useRef<HTMLDivElement>(null); const submission = useAction();
  const [eventsCollapsed, setEventsCollapsed] = useState(false); const [nodesCollapsed, setNodesCollapsed] = useState(false); const [help, setHelp] = useState(false); const [review, setReview] = useState(false);
  const editable = !solution && game?.phase === "initial_proposals" && !submission.pending;
  const draft = usePuzzleDraft(model, `${user!.id}:${game!.id}`, game!.puzzleProgress, progress => api.games.savePuzzle(game!.id, progress), editable);
  const requiredPieceIds = model.data.evidenceRequiredPieceIds;
  const evidenceEnabled = !solution && model.data.evidenceModelVersion === 1 && (requiredPieceIds === undefined || requiredPieceIds.length > 0);
  const evidenceSlots = draft.snapshot.slots.filter(slot => requiredPieceIds === undefined || requiredPieceIds.includes(slot.pieceId) || requiredPieceIds.includes(String(slot.relationPieceId || "")));
  const storyRef = useRef<HTMLDivElement>(null);
  const [activeEvidence, setActiveEvidence] = useState("");
  const evidenceTarget = evidenceSlots.find(slot => connectionId(slot.slotId, slot.pieceId) === activeEvidence) || evidenceSlots[0];
  const targetId = evidenceTarget ? connectionId(evidenceTarget.slotId, evidenceTarget.pieceId) : "";
  const readiness = useMemo(() => evidenceReadiness(draft.snapshot, model.data.evidenceSource, requiredPieceIds), [draft.snapshot, model.data.evidenceSource, requiredPieceIds]);
  function assign(slotId: string, pieceId: string, connected = false, anchor?: { x: number; y: number }) {
    draft.change(snapshot => place(model, snapshot, slotId, pieceId, connected, anchor));
    if (evidenceEnabled && (requiredPieceIds === undefined || requiredPieceIds.includes(pieceId)) && draft.current.current.slots.some(slot => slot.slotId === slotId && slot.pieceId === pieceId)) setActiveEvidence(connectionId(slotId, pieceId));
  }
  function chooseEvidence(target: EventTarget | null) {
    if (!evidenceEnabled || !(target instanceof Element)) return;
    const slotId = target.closest<HTMLElement>("[data-accept-argument-id]")?.dataset.acceptArgumentId || target.closest<HTMLElement>("[data-edge-id]")?.dataset.edgeId;
    const slot = draft.current.current.slots.find(slot => slot.slotId === slotId);
    if (slot && (requiredPieceIds === undefined || requiredPieceIds.includes(slot.pieceId) || requiredPieceIds.includes(String(slot.relationPieceId || "")))) setActiveEvidence(connectionId(slot.slotId, slot.pieceId));
  }
  const scenes = usePuzzleImages(model.data.scenes!);
  const sceneFor = (event: typeof model.data.events[number]) => scenes.find(scene => scene.order === event.scene_index) || scenes[event.scene_index];
  function connectionAnchor(pieceId: string, x: number, y: number) {
    const piece = [...(root.current?.querySelectorAll<HTMLElement>("[data-puzzle-board] .argument-piece") || [])].find(element => element.dataset.argumentId === pieceId);
    if (!piece) return undefined;
    const rect = piece.getBoundingClientRect();
    return rect.width && rect.height ? { x: Math.max(0,Math.min(1,(x-rect.left)/rect.width)), y: Math.max(0,Math.min(1,(y-rect.top)/rect.height)) } : undefined;
  }
  const pointer = usePuzzlePointer(root, editable, gesture => {
    if (gesture.kind === "piece") { if (gesture.over && gesture.over !== TRAY && !gesture.over.startsWith(EDGE)) assign(gesture.over,gesture.id); else draft.change(snapshot => dropPiece(model,snapshot,gesture,root.current?.querySelector<HTMLElement>("[data-puzzle-board]"),zoom())); }
    else if (gesture.kind === "event") draft.change(snapshot => dropEvent(snapshot,gesture,root.current?.querySelector<HTMLElement>("[data-puzzle-board]"),zoom()));
    else if (gesture.kind === "relation") {
      if (gesture.over?.startsWith("piece:")) assign(gesture.id,gesture.over.slice(6),true);
      else if (gesture.over?.startsWith("edge:")) draft.change(snapshot => relabelConnection(model,snapshot,gesture.over!.slice(5),gesture.id));
    }
    else assign(gesture.id,gesture.over!,true,connectionAnchor(gesture.over!,gesture.x,gesture.y));
  }, active => { if (viewport.api.current?.interaction(active) === false) return false; draft.interaction(active); return true; });
  const connector = pointer.gesture?.kind === "connector" ? { argumentId: pointer.gesture.id, x: pointer.gesture.x, y: pointer.gesture.y } : null;
  const returningPiece = pointer.gesture?.kind === "piece" && pointer.gesture.over === TRAY;
  const privateActive = Boolean(game && (game.phase === "initial_proposals" || solution && (game.phase === "setup" || activeTab === "solution")));
  const visible = privateActive && pathname === `/games/${encodeURIComponent(game!.id)}` && (activeTab === "proposals" && !solution || activeTab === "solution" || game?.phase === "setup" && solution);
  const dragging = dragKey(pointer.gesture); const changed = useMemo(() => [draft.snapshot, dragging], [draft.snapshot, dragging]);
  const viewport = usePuzzleViewport(root, `${user!.id}:${game!.id}:${solution}:${JSON.stringify(model.data)}`, solution, changed, connector, visible && !review, draft.interaction);
  const latest = useRef({ model, draft }); latest.current = { model, draft };
  useLayoutEffect(() => {
    const adapter = {
      proposal: (snapshot?: import("../types/contracts").PuzzleProgress) => buildProposal(latest.current.model,snapshot ? normalizeSnapshot(latest.current.model,snapshot) : latest.current.draft.current.current),
      flush: () => latest.current.draft.flush(),
    };
    return registerPuzzle(adapter);
  }, [token, game!.id]);
  useEffect(() => { if (!visible) pointer.cancel(); }, [visible]);
  const slots = solution ? [] : draft.snapshot.slots;
  const placedEvents = solution ? model.data.events.map(event => event.id) : draft.snapshot.placedEvents.map(event => event.eventId);
  const orderedEvents = solution ? [...model.data.events].sort((a,b) => `${a.trigger} ${a.description || ""}`.localeCompare(`${b.trigger} ${b.description || ""}`,undefined,{sensitivity:"base",numeric:true})) : placedEvents.map(id => model.data.events.find(event => event.id === id)!).filter(Boolean);
  const allPieces = model.pieces;
  const placed = new Set(slots.filter(slot => slot.mode === "placed").map(slot => slot.pieceId));
  const loose = new Set(draft.snapshot.loosePieces.map(piece => piece.pieceId));
  const sortedEvents = [...model.data.events].sort((a,b) => `${a.trigger} ${a.description || ""}`.localeCompare(`${b.trigger} ${b.description || ""}`,undefined,{sensitivity:"base",numeric:true}));
  const zoom = () => actualZoom(viewport.fit, viewport.user);
  function card(piece: Argument, loosePosition?: { left: string; top: string }, slotId?: string) {
    const offset = loosePosition ? dragOffset(pointer.gesture, piece.id, null, zoom()) : slotId ? dragOffset(pointer.gesture, piece.id, slotId, zoom()) : undefined;
    return <ArgumentCard key={piece.id} argument={piece} enabled={editable} selected={pointer.selected === piece.id} moving={pointer.gesture?.id === piece.id && pointer.gesture.kind === "piece" && !pointer.gesture.fromBoard} offset={offset} connected={slots.some(slot => slot.mode === "connected" && slot.pieceId === piece.id)} highlighted={pointer.gesture?.kind === "connector" && pointer.gesture.over === piece.id} loose={loosePosition} start={event => pointer.start(event,"piece",piece.id)} select={() => { if (editable) pointer.select(piece.id); }} />;
  }
  function cluster(event: typeof model.data.events[number]): ReactNode {
    return <EventCluster key={event.id} event={event} number={model.data.events.findIndex(item => item.id === event.id)+1} scene={sceneFor(event)} solution={solution}>{model.arguments.filter(arg => arg.eventId === event.id).map(arg => {
      const slot = slots.find(entry => entry.slotId === arg.id); const piece = slot?.mode === "placed" ? model.pieces.find(item => item.id === slot.pieceId) : undefined;
      return <ArgumentTarget key={arg.id} argument={arg} solution={solution} selected={Boolean(pointer.selected)} over={pointer.gesture?.kind === "piece" && pointer.gesture.moved && pointer.gesture.over === arg.id} connected={slot?.mode === "connected" ? slot.pieceId : undefined} place={() => { if (pointer.selected) { assign(arg.id,pointer.selected!); pointer.select(null); } }}>{piece ? card(piece,undefined,arg.id) : null}</ArgumentTarget>;
    })}</EventCluster>;
  }
  function freeEvent(event: typeof model.data.events[number]): ReactNode {
    const index = placedEvents.indexOf(event.id);
    const position = draft.snapshot.placedEvents.find(entry => entry.eventId === event.id) || { eventId: event.id, ...defaultEventPosition(Math.max(0,index)) };
    const argumentsForEvent = model.arguments.filter(argument => argument.eventId === event.id);
    const eventEdges = argumentsForEvent.flatMap(argument => { const slot = slots.find(entry => entry.slotId === argument.id); return slot ? [{ id: argument.id, role: argument.role, pieceId: slot.pieceId, anchorX: slot.anchorX, anchorY: slot.anchorY }] : []; });
    const available = argumentsForEvent.find(argument => !slots.some(slot => slot.slotId === argument.id));
    return <FreeGraphEvent key={event.id} event={event} scene={sceneFor(event)} position={position} offset={eventDragOffset(pointer.gesture,event.id,zoom())} edges={eventEdges} next={available ? { id: available.id, role: available.role } : undefined} active={pointer.keyboardConnector} selectedPiece={pointer.selected} startMove={eventPointer => pointer.start(eventPointer,"event",event.id)} startConnect={(eventPointer,id) => pointer.start(eventPointer,"connector",id)} beginConnect={pointer.beginConnector} connectSelected={id => { if (pointer.selected) { assign(id,pointer.selected,true); pointer.select(null); } }} />;
  }
  const geometry = new Map(viewport.geometry.edges.map(edge => [edge.id,edge]));
  const marker = `react-puzzle-arrow-${user!.id.replace(/[^a-z0-9]/gi,"")}`;
  return <div ref={root} data-native-puzzle="true" data-piece-relations="false" {...pointer.handlers} onPointerDownCapture={event => chooseEvidence(event.target)} onClickCapture={event => chooseEvidence(event.target)} onKeyDownCapture={event => { if (event.key === "Enter" || event.key === " ") chooseEvidence(event.target); }}>
    {solution && <nav className="mode-tabs" aria-label="Game modes"><button className={`mode-tab ${review ? "" : "active"}`} onClick={() => setReview(false)}>Puzzle</button><button className={`mode-tab ${review ? "active" : ""}`} onClick={() => setReview(true)}>Review</button></nav>}
    <div id="reactPuzzleMode" className={`mode-view active ${solution ? "" : "initial-proposal-presentation"}`} hidden={review}>
      <StoryPanel data={model.data} solution={solution} storyRef={storyRef} evidence={evidenceEnabled && model.data.evidenceSource ? <StoryEvidence model={model} snapshot={draft.snapshot} story={storyRef} activeId={targetId} select={setActiveEvidence} change={draft.change} editable={editable && visible && !review} status={draft.status} /> : undefined} /><Storyboard scenes={scenes} solution={solution} />
      <div className="section-heading puzzle-proposal-heading"><h2>{solution ? "Solution Board" : "Build Your Story Graph"}</h2>{!solution && <div className="puzzle-actions">{evidenceEnabled && <div className={`proposal-evidence-readiness${readiness.ready ? " is-ready" : ""}`} role="status"><strong>{readiness.ready ? "Required evidence ready" : `${readiness.covered} of ${readiness.required} required connections supported`}</strong><span>{readiness.missing.length ? `${readiness.missing.length} still need evidence — choose a required connection above.` : readiness.required ? "Every required connection has evidence." : "None of your current connections require evidence."}</span></div>}<button id="reactSubmitPuzzleButton" className="native-submit-puzzle" disabled={!editable || evidenceEnabled && !readiness.ready} onClick={() => void submission.run(submitPuzzle)}>Submit proposal</button><div className="mp-proposal-info-wrapper"><button className="mp-proposal-info-button" aria-label="Proposal instructions" aria-expanded={help} onClick={() => setHelp(!help)}>i</button><div className="mp-proposal-info-card" hidden={!help}><strong>Building your proposal</strong><p>Review the source text and your assigned nodes, then build connections that represent your understanding of the story.</p><p>When your graph is ready, submit your proposal. You can resubmit until this phase ends; only your latest submission counts.</p><button className="mp-proposal-info-got-it" onClick={() => setHelp(false)}>Got it</button></div></div></div>}</div>
      {!solution && <PuzzleProgress status={draft.status} error={draft.error || submission.error} retry={() => void draft.flush().catch(() => {})} />}
      <div className={`puzzle-layout ${solution ? "puzzle-readonly solution-board-layout" : "initial-proposal-grid"} ${eventsCollapsed ? "puzzle-events-collapsed" : ""} ${nodesCollapsed ? "puzzle-arguments-collapsed" : ""}`} id="reactPuzzleLayout">
        {!solution && <aside aria-labelledby="reactPuzzleEventColumnTitle" className={`puzzle-side-column puzzle-event-column ${eventsCollapsed ? "is-collapsed" : ""}`}><div className="puzzle-side-heading"><h3 id="reactPuzzleEventColumnTitle" className="subhead">Edge Pieces</h3><button className="secondary icon-button puzzle-panel-toggle" aria-controls="reactPuzzleEventColumn" aria-label={eventsCollapsed ? "Show edge pieces panel" : "Hide edge pieces panel"} aria-expanded={!eventsCollapsed} onClick={() => setEventsCollapsed(!eventsCollapsed)}><span className="puzzle-panel-toggle-icon">{eventsCollapsed ? "→" : "←"}</span></button></div><div className="puzzle-grid-instruction"><span className="instruction-icon" aria-hidden="true">↗</span><div><strong>Events and labels make the edges</strong><p>Drag an event to the graph to create arrows. Drag any label below onto an arrow; labels can be reused.</p></div></div><div id="reactPuzzleEventColumn" className="puzzle-column-list" aria-hidden={eventsCollapsed} hidden={eventsCollapsed}><div className="puzzle-piece-group"><span>Events</span>{sortedEvents.filter(event => !placedEvents.includes(event.id)).map(event => <EventCard key={event.id} event={event} scene={sceneFor(event)} enabled={editable} start={eventPointer => pointer.start(eventPointer,"event",event.id)} add={() => draft.change(snapshot => ({ ...snapshot, placedEvents: [...snapshot.placedEvents, { eventId: event.id, ...defaultEventPosition(snapshot.placedEvents.length) }] }))} />)}</div><div className="puzzle-piece-group"><span>Arrow labels — reusable</span>{model.edgePieces.map(piece => <EdgePieceCard key={piece.id} piece={piece} enabled={editable} start={event => pointer.start(event,"relation",piece.id)} />)}</div></div></aside>}
        <div className="puzzle-board-area"><div className="board-heading"><h3 className="subhead">{solution ? "Teacher Solution Board" : "Your Story Graph"}</h3><ZoomControls value={viewport.user} change={viewport.zoomUser} /></div>
          <GraphViewport solution={solution} stageStyle={viewport.stageStyle} {...viewport.panHandlers} onScroll={event => viewport.scrolled(event.currentTarget)}><div id="reactPuzzleBoard" aria-live="polite" data-puzzle-board style={viewport.boardStyle} data-fit-scale={viewport.fit} data-max-scale="1.5" data-user-zoom={viewport.user} className={`puzzle-board argument-graph story-argument-graph ${solution ? "solution-argument-graph solution-board puzzle-board-readonly" : "initial-proposal-grid"}`}>
            <GraphCanvas arguments={model.arguments} geometry={viewport.geometry} marker={marker} connect={(event,id)=>pointer.start(event,"connector",id)} />
            {!solution && <div className="story-grid-feedback" role="status">{pointer.selected ? "Selected. Choose Draw arrow on an event to connect it. Escape cancels." : pointer.feedback}</div>}
            {solution ? <div className="story-event-grid" style={{ "--event-grid-rows": Math.max(1,model.data.events.length) } as CSSProperties}>{orderedEvents.map(cluster)}</div> : <div className="free-graph-event-layer">{orderedEvents.map(freeEvent)}</div>}
            <div className="argument-piece-layer">{draft.snapshot.loosePieces.map(entry => { const piece = model.pieces.find(item => item.id === entry.pieceId); return piece && !placed.has(piece.id) ? card(piece,entry) : null; })}</div>
            {model.arguments.filter(arg => placedEvents.includes(arg.eventId)).map(arg => { const edge = geometry.get(arg.id); const slot = slots.find(slot => slot.slotId === arg.id); const connected = Boolean(slot); const sourceEvent = model.data.events.find(event => event.id === arg.eventId); const label = slot?.relationPieceId ? model.edgePieces.find(piece => piece.id === slot.relationPieceId)?.value : undefined; return <Fragment key={arg.id}>{edge && connected && <span className={`argument-edge-label event-edge-label ${arg.role}-edge-label`} data-edge-id={arg.id} data-event-id={arg.eventId} style={{ left: edge.label.x, top: edge.label.y }} aria-label={`Event edge: ${label || sourceEvent?.trigger || "Event"}`}>{label || sourceEvent?.trigger || "Event"}</span>}{editable && connected && <button className="disconnect-connection-button" data-argument-id={arg.id} style={edge ? { left: edge.end.x, top: edge.end.y } : undefined} aria-label="Disconnect arrow" onClick={() => draft.change(snapshot => ({ ...snapshot, slots: snapshot.slots.filter(slot => slot.slotId !== arg.id) }))}>×</button>}</Fragment>; })}
          </div></GraphViewport>
        </div>
        {!solution && <aside aria-labelledby="reactPuzzleNodeColumnTitle" className={`puzzle-side-column puzzle-argument-column puzzle-node-column ${nodesCollapsed ? "is-collapsed" : ""} ${returningPiece ? "piece-return-target" : ""}`}><div className="puzzle-side-heading"><h3 id="reactPuzzleNodeColumnTitle" className="subhead">Node Pieces</h3><button className="secondary icon-button puzzle-panel-toggle" aria-controls="reactPuzzleNodeColumn" aria-label={nodesCollapsed ? "Show node pieces panel" : "Hide node pieces panel"} aria-expanded={!nodesCollapsed} onClick={() => setNodesCollapsed(!nodesCollapsed)}><span className="puzzle-panel-toggle-icon">{nodesCollapsed ? "←" : "→"}</span></button></div><div className="puzzle-grid-instruction"><span className="instruction-icon" aria-hidden="true">●</span><div><strong>Each node is used once</strong><p>Place a Who, Which, Where, or When piece on the graph, then connect an event arrow to it.</p></div></div><div id="reactPuzzleNodeColumn" className="puzzle-column-list" aria-hidden={nodesCollapsed} hidden={nodesCollapsed}>{allPieces.filter(piece => !placed.has(piece.id) && !loose.has(piece.id)).map(piece => card(piece))}</div></aside>}
      </div>
    </div>
    {solution && <SolutionReview model={model} scenes={scenes} open={review} />}
    <DragPreview root={root} gesture={pointer.gesture} label={model.edgePieces.find(piece => piece.id === pointer.gesture?.id)?.value || model.pieces.find(piece => piece.id === pointer.gesture?.id)?.value || model.data.events.find(event => event.id === pointer.gesture?.id)?.trigger || model.arguments.find(argument => argument.id === pointer.gesture?.id)?.label || ""} />
  </div>;
}
export function PrivatePuzzleBoard() {
  const { game, user, token, ready } = useSession();
  const input = game?.puzzleData as PuzzleData | undefined;
  const identity = JSON.stringify(input || null);
  const model = useMemo(() => ready && input?.events?.length ? describePuzzle(input) : null, [ready,identity]);
  if (!model || !user || !game) return null;
  return <PuzzleBoard key={`${user.id}:${token}:${game.id}:${identity}`} model={model} solution={user.role === "teacher"} />;
}
