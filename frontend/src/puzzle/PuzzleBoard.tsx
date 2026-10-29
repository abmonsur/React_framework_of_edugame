import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useSession } from "../state/session";
import { useAction } from "../hooks/useAction";
import { SolutionReview } from "../results/SolutionReview";
import { GraphCanvas } from "./GraphCanvas";
import { GraphViewport, ZoomControls } from "./GraphViewport";
import { ArgumentCard } from "./ArgumentCard";
import { ArgumentTarget, EventCluster } from "./EventCluster";
import { StoryEvidence } from "./StoryEvidence";
import { connectionId, evidenceReadiness } from "./evidence";
import { StoryPanel, Storyboard, EventCard } from "./StoryPanel";
import { DragPreview } from "./DragPreview";
import { describePuzzle, place, buildProposal, relation, normalizeSnapshot } from "./model";
import { usePuzzleDraft } from "./usePuzzleDraft";
import { usePuzzlePointer } from "./usePuzzlePointer";
import { usePuzzleImages } from "./usePuzzleImages";
import { usePuzzleViewport } from "./usePuzzleViewport";
import type { Argument, PuzzleData, PuzzleModel } from "./types";

export function PuzzleProgress({ status, error, retry }: { status: string; error: string; retry(): void }) { return <div className="puzzle-submit-status" role="status" aria-live="polite"><span>{status}</span>{error && <><p className="status-line error" role="alert">{error}</p><button className="secondary" onClick={retry}>Retry save</button></>}</div>; }
function Instruction({ events }: { events: boolean }) { return <div className="puzzle-grid-instruction"><span className="instruction-icon" aria-hidden="true">{events ? "＋" : "↗"}</span><div><strong>{events ? "Choose an event" : "Connect the pieces"}</strong><p>{events ? "Click an event to add it below the existing events in your story graph. Scroll down to view and connect arguments to newly added events." : "Drag an argument into a slot, or select it and click a slot."}</p></div></div>; }
export function PuzzleBoard({ model, solution }: { model: PuzzleModel; solution: boolean }) {
  const { user, token, game, activeTab, api, submitPuzzle, registerPuzzle } = useSession(); const { pathname } = useLocation();
  const root = useRef<HTMLDivElement>(null); const submission = useAction();
  const [eventsCollapsed, setEventsCollapsed] = useState(false); const [argsCollapsed, setArgsCollapsed] = useState(false); const [help, setHelp] = useState(false); const [review, setReview] = useState(false);
  const editable = !solution && game?.phase === "initial_proposals" && !submission.pending;
  const draft = usePuzzleDraft(model, `${user!.id}:${game!.id}`, game!.puzzleProgress, progress => api.games.savePuzzle(game!.id, progress), editable);
  const evidenceEnabled = !solution && model.data.evidenceModelVersion === 1;
  const storyRef = useRef<HTMLDivElement>(null);
  const [activeEvidence, setActiveEvidence] = useState("");
  const evidenceTarget = draft.snapshot.slots.find(slot => connectionId(slot.slotId, slot.pieceId) === activeEvidence) || draft.snapshot.slots[0];
  const targetId = evidenceTarget ? connectionId(evidenceTarget.slotId, evidenceTarget.pieceId) : "";
  const readiness = useMemo(() => evidenceReadiness(draft.snapshot, model.data.evidenceSource), [draft.snapshot, model.data.evidenceSource]);
  function assign(slotId: string, pieceId: string, connected = false) {
    draft.change(snapshot => place(model, snapshot, slotId, pieceId, connected));
    if (evidenceEnabled && draft.current.current.slots.some(slot => slot.slotId === slotId && slot.pieceId === pieceId)) setActiveEvidence(connectionId(slotId, pieceId));
  }
  function chooseEvidence(target: EventTarget | null) {
    if (!evidenceEnabled || !(target instanceof Element)) return;
    const slotId = target.closest<HTMLElement>("[data-accept-argument-id]")?.dataset.acceptArgumentId || target.closest<HTMLElement>("[data-edge-id]")?.dataset.edgeId;
    const slot = draft.current.current.slots.find(slot => slot.slotId === slotId);
    if (slot) setActiveEvidence(connectionId(slot.slotId, slot.pieceId));
  }
  const scenes = usePuzzleImages(model.data.scenes!);
  const sceneFor = (event: typeof model.data.events[number]) => scenes.find(scene => scene.order === event.scene_index) || scenes[event.scene_index];
  const pointer = usePuzzlePointer(root, editable, gesture => {
    if (gesture.kind === "piece") assign(gesture.over!,gesture.id);
    else assign(gesture.id,gesture.over!,true);
  }, active => { if (viewport.api.current?.interaction(active) === false) return false; draft.interaction(active); return true; });
  const connector = pointer.gesture?.kind === "connector" ? { argumentId: pointer.gesture.id, x: pointer.gesture.x, y: pointer.gesture.y } : null;
  const privateActive = Boolean(game && (game.phase === "initial_proposals" || solution && (game.phase === "setup" || activeTab === "solution")));
  const visible = privateActive && pathname === `/games/${encodeURIComponent(game!.id)}` && (activeTab === "proposals" && !solution || activeTab === "solution" || game?.phase === "setup" && solution);
  const viewport = usePuzzleViewport(root, `${user!.id}:${game!.id}:${solution}:${JSON.stringify(model.data)}`, solution, draft.snapshot, connector, visible && !review, draft.interaction);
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
  function card(piece: Argument, loosePosition?: { left: string; top: string }) {
    return <ArgumentCard key={piece.id} argument={piece} hideRole={model.data.argumentModelVersion === 2} enabled={editable} selected={pointer.selected === piece.id} moving={pointer.gesture?.id === piece.id && pointer.gesture.kind === "piece"} connected={slots.some(slot => slot.mode === "connected" && slot.pieceId === piece.id)} highlighted={pointer.gesture?.kind === "connector" && pointer.gesture.over === piece.id} loose={loosePosition} start={event => pointer.start(event,"piece",piece.id)} select={() => { if (editable) pointer.select(piece.id); }} />;
  }
  function cluster(event: typeof model.data.events[number]): ReactNode {
    return <EventCluster key={event.id} event={event} number={model.data.events.findIndex(item => item.id === event.id)+1} scene={sceneFor(event)} solution={solution}>{model.arguments.filter(arg => arg.eventId === event.id).map(arg => {
      const slot = slots.find(entry => entry.slotId === arg.id); const piece = slot?.mode === "placed" ? model.pieces.find(item => item.id === slot.pieceId) : undefined;
      return <ArgumentTarget key={arg.id} argument={arg} solution={solution} selected={Boolean(pointer.selected)} over={pointer.gesture?.kind === "piece" && pointer.gesture.moved && pointer.gesture.over === arg.id} connected={slot?.mode === "connected" ? slot.pieceId : undefined} place={() => { if (pointer.selected) { assign(arg.id,pointer.selected!); pointer.select(null); } }}>{piece ? card(piece) : null}</ArgumentTarget>;
    })}</EventCluster>;
  }
  const geometry = new Map(viewport.geometry.edges.map(edge => [edge.id,edge]));
  const marker = `react-puzzle-arrow-${user!.id.replace(/[^a-z0-9]/gi,"")}`;
  return <div ref={root} data-native-puzzle="true" {...pointer.handlers} onPointerDownCapture={event => chooseEvidence(event.target)} onClickCapture={event => chooseEvidence(event.target)} onKeyDownCapture={event => { if (event.key === "Enter" || event.key === " ") chooseEvidence(event.target); }}>
    {solution && <nav className="mode-tabs" aria-label="Game modes"><button className={`mode-tab ${review ? "" : "active"}`} onClick={() => setReview(false)}>Puzzle</button><button className={`mode-tab ${review ? "active" : ""}`} onClick={() => setReview(true)}>Review</button></nav>}
    <div id="reactPuzzleMode" className={`mode-view active ${solution ? "" : "initial-proposal-presentation"}`} hidden={review}>
      <StoryPanel data={model.data} solution={solution} storyRef={storyRef} evidence={evidenceEnabled && model.data.evidenceSource ? <StoryEvidence model={model} snapshot={draft.snapshot} story={storyRef} activeId={targetId} select={setActiveEvidence} change={draft.change} editable={editable && visible && !review} status={draft.status} /> : undefined} /><Storyboard scenes={scenes} solution={solution} />
      <div className="section-heading puzzle-proposal-heading"><h2>{solution ? "Solution Board" : "Build Your Story Graph"}</h2>{!solution && <div className="puzzle-actions">{evidenceEnabled && <div className={`proposal-evidence-readiness${readiness.ready ? " is-ready" : ""}`} role="status"><strong>{readiness.ready ? "Evidence ready" : `${readiness.covered} of ${draft.snapshot.slots.length} connections supported`}</strong><span>{readiness.missing.length ? `${readiness.missing.length} still need evidence — choose a connection above.` : !draft.snapshot.slots.length ? "Create a connection and add supporting evidence." : "Every connection has supporting evidence."}</span></div>}<button id="reactSubmitPuzzleButton" className="native-submit-puzzle" disabled={!editable || evidenceEnabled && !readiness.ready} onClick={() => void submission.run(submitPuzzle)}>Submit proposal</button><div className="mp-proposal-info-wrapper"><button className="mp-proposal-info-button" aria-label="Proposal instructions" aria-expanded={help} onClick={() => setHelp(!help)}>i</button><div className="mp-proposal-info-card" hidden={!help}><strong>Building your proposal</strong><p>Review the source text and your assigned nodes, then build connections that represent your understanding of the story.</p><p>When your graph is ready, submit your proposal. You can resubmit until this phase ends; only your latest submission counts.</p><button className="mp-proposal-info-got-it" onClick={() => setHelp(false)}>Got it</button></div></div></div>}</div>
      {!solution && <PuzzleProgress status={draft.status} error={draft.error || submission.error} retry={() => void draft.flush().catch(() => {})} />}
      <div className={`puzzle-layout ${solution ? "puzzle-readonly" : "initial-proposal-grid"} ${eventsCollapsed ? "puzzle-events-collapsed" : ""} ${argsCollapsed ? "puzzle-arguments-collapsed" : ""}`} id="reactPuzzleLayout">
        <aside aria-labelledby="reactPuzzleEventColumnTitle" className={`puzzle-side-column puzzle-event-column ${eventsCollapsed ? "is-collapsed" : ""}`}><div className="puzzle-side-heading"><h3 id="reactPuzzleEventColumnTitle" className="subhead">Events</h3><button className="secondary icon-button puzzle-panel-toggle" aria-controls="reactPuzzleEventColumn" aria-label={eventsCollapsed ? "Show events panel" : "Hide events panel"} aria-expanded={!eventsCollapsed} onClick={() => setEventsCollapsed(!eventsCollapsed)}><span className="puzzle-panel-toggle-icon">{eventsCollapsed ? "→" : "←"}</span></button></div><Instruction events /><div id="reactPuzzleEventColumn" className="puzzle-column-list" aria-hidden={eventsCollapsed} hidden={eventsCollapsed}>{[...model.data.events].sort((a,b) => `${a.trigger} ${a.description || ""}`.localeCompare(`${b.trigger} ${b.description || ""}`,undefined,{sensitivity:"base",numeric:true})).filter(event => solution || !placedEvents.includes(event.id)).map(event => <EventCard key={event.id} event={event} scene={sceneFor(event)} enabled={editable} add={() => draft.change(snapshot => ({ ...snapshot, placedEvents: [...snapshot.placedEvents, { eventId: event.id, left: "", top: "" }] }))} />)}</div></aside>
        <div className="puzzle-board-area"><div className="board-heading"><h3 className="subhead">{solution ? "Teacher Solution Board" : "Your Story Graph"}</h3><ZoomControls value={viewport.user} change={viewport.zoomUser} /></div>
          <GraphViewport solution={solution} stageStyle={viewport.stageStyle} {...viewport.panHandlers} onScroll={event => viewport.scrolled(event.currentTarget)}><div id="reactPuzzleBoard" aria-live="polite" data-puzzle-board style={viewport.boardStyle} data-fit-scale={viewport.fit} data-max-scale="1.5" data-user-zoom={viewport.user} className={`puzzle-board argument-graph story-argument-graph ${solution ? "solution-argument-graph solution-board puzzle-board-readonly" : "initial-proposal-grid"}`}>
            <GraphCanvas arguments={model.arguments} geometry={viewport.geometry} marker={marker} connect={(event,id)=>pointer.start(event,"connector",id)} />
            {!solution && <div className="story-grid-feedback" role="status">{pointer.selected ? "Select a target to connect this argument. Escape cancels." : pointer.feedback}</div>}
            <div className="story-event-grid" style={{ "--event-grid-rows": Math.max(1,model.data.events.length) } as CSSProperties}>{solution ? orderedEvents.map(cluster) : model.data.events.map((_,index) => <div className="story-event-cell" key={index}>{orderedEvents[index] ? cluster(orderedEvents[index]) : null}</div>)}</div>
            <div className="argument-piece-layer">{draft.snapshot.loosePieces.map(entry => { const piece = model.pieces.find(item => item.id === entry.pieceId); return piece && !placed.has(piece.id) ? card(piece,entry) : null; })}</div>
            {model.arguments.filter(arg => placedEvents.includes(arg.eventId)).map(arg => { const edge = geometry.get(arg.id); const connected = slots.some(slot => slot.slotId === arg.id && slot.mode === "connected"); return <Fragment key={arg.id}><span className={`argument-edge-label ${arg.role}-edge-label`} data-edge-id={arg.id} data-event-id={arg.eventId} style={edge ? { left: edge.label.x, top: edge.label.y } : undefined} role={editable ? "button" : undefined} tabIndex={editable ? 0 : undefined} aria-label={`Connect ${arg.label} relation to an argument card`} aria-pressed={editable ? pointer.keyboardConnector === arg.id : undefined} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); pointer.beginConnector(arg.id); } }} onPointerDown={event => pointer.start(event,"connector",arg.id)}>{model.data.argumentModelVersion === 2 && !solution ? "Connect" : relation(arg.role)}</span>{editable && <button className="disconnect-connection-button" data-argument-id={arg.id} hidden={model.data.argumentModelVersion === 2 ? !slots.some(slot => slot.slotId === arg.id) : !connected} style={edge ? { left: edge.end.x, top: edge.end.y } : undefined} aria-label={`Disconnect ${arg.label}`} onClick={() => draft.change(snapshot => ({ ...snapshot, slots: snapshot.slots.filter(slot => slot.slotId !== arg.id) }))}>×</button>}</Fragment>; })}
          </div></GraphViewport>
        </div>
        <aside aria-labelledby="reactPuzzleArgumentColumnTitle" className={`puzzle-side-column puzzle-argument-column ${argsCollapsed ? "is-collapsed" : ""}`}><div className="puzzle-side-heading"><h3 id="reactPuzzleArgumentColumnTitle" className="subhead">Arguments</h3><button className="secondary icon-button puzzle-panel-toggle" aria-controls="reactPuzzleArgumentColumn" aria-label={argsCollapsed ? "Show arguments panel" : "Hide arguments panel"} aria-expanded={!argsCollapsed} onClick={() => setArgsCollapsed(!argsCollapsed)}><span className="puzzle-panel-toggle-icon">{argsCollapsed ? "←" : "→"}</span></button></div><Instruction events={false} /><div id="reactPuzzleArgumentColumn" className="puzzle-column-list" aria-hidden={argsCollapsed} hidden={argsCollapsed}>{!solution && allPieces.filter(piece => model.data.argumentModelVersion === 2 || !placed.has(piece.id) && !loose.has(piece.id)).map(piece => card(piece))}</div></aside>
      </div>
    </div>
    {solution && <SolutionReview model={model} scenes={scenes} open={review} />}
    <DragPreview root={root} gesture={pointer.gesture} label={model.pieces.find(piece => piece.id === pointer.gesture?.id)?.value || ""} />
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
