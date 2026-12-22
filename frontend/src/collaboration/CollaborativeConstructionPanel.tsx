import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { useSession } from "../state/session";
import { describePuzzle, withCustomEvents } from "../puzzle/model";
import { CollaborativeGraph } from "./CollaborativeGraph";
import { GenericCollaborativeGraph } from "./GenericCollaborativeGraph";
import { useConstruction } from "./useConstruction";
import { RecentMoves } from "./RecentMoves";
import { TurnControls } from "./TurnControls";
import { HighlightGuide } from "./HighlightGuide";
import { NodeDetail } from "./NodeDetail";
import type { CollaborationGame } from "./types";
export function CollaborativeConstructionPanel() {
  const session=useSession();const game=session.game as CollaborationGame;const {pathname}=useLocation();
  const board=game.phase==="corrections" ? game.correctionBoard : undefined;
  const data=board?.puzzleData ?? game.puzzleData;
  const input=JSON.stringify(data || null);
  const model=useMemo(() => data && (board || data.events.length) ? describePuzzle(data) : null,[input]);
  const controller=useConstruction(game,model);const [selected,select]=useState("");const [guideOpen,setGuideOpen]=useState(false);
  const visible=session.activeTab === (board ? "corrections" : "shared") && pathname === `/games/${encodeURIComponent(game.id)}`;
  const guide=!board && <HighlightGuide open={guideOpen} close={() => setGuideOpen(false)}/>;
  const controls=<>{!board && <button className="secondary" aria-controls="reactHighlightGuidePanel" aria-expanded={guideOpen} onClick={() => setGuideOpen(!guideOpen)}>Highlights</button>}<TurnControls game={game} controller={controller}/></>;
  const identity=`${session.user!.id}:${game.id}:${game.phase}:${input}`;
  return <section data-native-construction="true">
    {model && !board?.generic && <section className="story-reader"><div className="section-heading"><h2>Story Source</h2></div><div className="story-text">{(model.data.story || model.data.events.map(event => event.description).filter(Boolean).join("\n\n")).split(/\n\s*\n/).filter(Boolean).map((paragraph,index) => <p key={index}>{paragraph}</p>)}</div></section>}
    {!board && <RecentMoves game={game}/>}
    <div role="status" aria-live="polite" className="mp-construction-announcement">{controller.error ? "" : controller.feedback}</div>
    {controller.error && <p className="status-line error" role="alert">{controller.error}</p>}
    {model ? <CollaborativeGraph guide={guide} game={game} model={withCustomEvents(model,controller.snapshot)} controller={controller} identity={identity} visible={visible} selectNode={select}>{controls}</CollaborativeGraph> : <GenericCollaborativeGraph guide={guide} game={game} userId={session.user!.id} identity={identity} selected={selected} select={select}>{controls}</GenericCollaborativeGraph>}
    {!board && <NodeDetail game={game} nodeId={selected} close={() => select("")} model={session.user!.role === "student" ? model : null} controller={controller} userId={session.user!.id}/> }
  </section>;
}
