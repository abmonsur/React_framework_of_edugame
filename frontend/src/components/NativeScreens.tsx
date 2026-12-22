import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { usePageScroll } from "../hooks/usePageScroll";
import { useSession } from "../state/session";
import { AuthenticationScreen } from "./AuthenticationScreen";
import { MainNavigation } from "./MainNavigation";
import { HomeScreen, MyGamesScreen } from "./GameManagement";
import { PlayerRoster, GameTitle, PhaseProgress, JoinCode, TeacherControls } from "./WorkspaceChrome";
import { TAB_LABELS } from "./workspace-model";
import { PrivatePuzzleBoard } from "../puzzle/PuzzleBoard";
import { SubmissionGallery } from "../submissions/SubmissionGallery";
import { ComparisonWorkspace } from "../submissions/ComparisonWorkspace";
import { SubmissionReferenceContext } from "../submissions/context";
import { createSubmissionReference } from "../submissions/reference";
import { CollaborativeConstructionPanel } from "../collaboration/CollaborativeConstructionPanel";
import { ChatPanel } from "../discussion/ChatPanel";
import { CorrectionsPanel } from "../discussion/CorrectionsPanel";
import { ResultsPanel } from "../results/ResultsPanel";
import { FeedbackStatus, FeedbackToast } from "../results/FeedbackNotifications";
import { GenericProposalForm } from "./GenericProposalForm";
import { PhaseTutorial } from "./PhaseTutorial";
import { PhaseMosaic } from "./PhaseMosaic";
import { EvidenceRequirements } from "./EvidenceRequirements";
export function NativeScreens() {
    const s = useSession();
    const { user, token, game, activeTab, tabs } = s;
    const { pathname } = useLocation();
    const inGame = Boolean(user && game && pathname === `/games/${encodeURIComponent(game.id)}`);
    const teacher = user?.role === "teacher";
    const identity = `${user?.id}:${token}:${game?.id}`;
    usePageScroll(`${user?.id}:${token}`, inGame ? `${pathname}:${game?.id}:${game?.phase}:${activeTab}` : pathname);
    const privateVisible = Boolean(game?.puzzleData?.events.length && (activeTab === "solution" && teacher || activeTab === "proposals" && !teacher && game.phase === "initial_proposals"));
    const reference = useMemo(() => game && user ? createSubmissionReference(game, user, { score: (id, name) => s.scoreProposal(id, name), select: (id, name) => s.selectProposal(id, name) }) : null, [game, user, token]);
    useEffect(() => { const classes: Record<string, boolean> = { "pre-auth": !user, "mp-teacher": teacher, "mp-student": user?.role === "student", "mp-view-home": Boolean(user && pathname === "/"), "mp-view-my-games": Boolean(user && pathname === "/games"), "mp-in-game": inGame, "mp-has-puzzle": Boolean(inGame && game?.puzzleData && privateVisible), "mp-phase-final": game?.phase === "final_results", "mp-phase-discussion": game?.phase === "scoring_discussion", "mp-phase-corrections": game?.phase === "corrections", "mp-phase-initial-proposals": game?.phase === "initial_proposals" || game?.phase === "collaborative_construction", "mp-collaborative-puzzle": Boolean(game?.phase === "corrections" || game?.puzzleData && game.phase === "collaborative_construction"), "mp-solution-workspace-active": Boolean(inGame && teacher && activeTab === "solution") }; document.body.classList.add("setup-collapsed", "options-collapsed"); Object.entries(classes).forEach(([name, value]) => document.body.classList.toggle(name, value)); }, [user, pathname, game?.phase, game?.puzzleData, inGame, teacher, activeTab, privateVisible]);
    return <SubmissionReferenceContext.Provider value={reference}>
  <header className="app-header"><div className="app-header-brand"><div className="app-header-logo-wrap"><img className="app-header-logo" src="/mosaic/Mosaiclogo1.png" alt="MOSAIC Game logo"/></div><h1>MOSAIC GAME</h1></div><MainNavigation /></header>
  <section id="multiplayerApp" className="multiplayer-shell" aria-label="Multiplayer prototype"><FeedbackStatus /><AuthenticationScreen />{!s.restored && <p role="status">Restoring session…</p>}{s.error && <div role="alert"><p>{s.error}</p><button onClick={s.clearError}>Dismiss</button></div>}
   <HomeScreen /><MyGamesScreen />{s.gameLoading && <p role="status">Loading game…</p>}
   <section id="mpGameWorkspace" className="mp-workspace" hidden={!inGame}>
    <div className="mp-game-header"><GameTitle /><PhaseProgress /><JoinCode /><div className="mp-game-header-item mp-game-score-item"><span className="mp-game-header-label">SCORE</span><div className="mp-game-score"><strong id="score">0</strong><span>points</span></div></div><TeacherControls /></div>
    <div id="mpWorkspaceContainer" className="mp-workspace-container">
     <nav id="mpWorkspaceTabs" className="mp-workspace-tabs" aria-label="Game workspace" hidden={!game}>{tabs.map(tab => <button key={tab} id={tab === "solution" ? "mpSolutionBoardTab" : undefined} className={`mp-workspace-tab ${activeTab === tab ? "active" : ""}`} data-workspace-tab={tab} aria-selected={activeTab === tab} onClick={() => s.selectTab(tab)}>{tab === "lenses" && teacher ? "All Submissions" : TAB_LABELS[tab]}</button>)}</nav>
     <div id="mpWorkspacePanelHost" className="mp-workspace-panel-host"><section id="mpPrivateBoardPanel" className="game-panel" aria-label="Story game" hidden={!privateVisible}><PrivatePuzzleBoard /></section></div>
     <div id="mpAssignmentsWorkspace" className="mp-main-grid mp-setup-main-grid" data-workspace-panel="assignments" hidden={!["source", "players"].includes(activeTab)}><section className="mp-panel mp-player-panel mp-setup-assignments"><div className="mp-assignment-layout"><aside id="mpPlayersWorkspace" className="mp-student-column" data-workspace-panel="players" hidden={activeTab !== "players"}><div className="mp-student-column-heading"><h4>Players</h4><span id="mpStudentCount" className="mp-student-count">{game?.players.filter(p => p.role === "student").length || 0}</span></div><PlayerRoster /></aside><div id="mpSourceWorkspace" className="mp-assignment-content" data-workspace-panel="source" hidden={activeTab !== "source"}><section className="mp-source-text-panel"><div className="mp-assignment-panel-heading"><h4>Story Source</h4></div><div id="mpAssignedTexts" className="mp-source-text-content">{game?.sourceTexts.length ? game.sourceTexts.map(text => <article key={text.id} className="mp-text-card"><strong>{text.title}</strong><p>{text.body}</p></article>) : <p>No visible source texts.</p>}</div></section></div></div></section></div>
     <EvidenceRequirements />
     {game && user && <ComparisonWorkspace key={identity}/>}
     <section id="mpSharedGraphPanel" className="mp-panel" data-workspace-panel="shared" hidden={activeTab !== "shared"}>{game && user && game.phase === "collaborative_construction" && <CollaborativeConstructionPanel key={identity}/>}</section>
     <section id="mpProposalsPanel" className={`mp-panel ${teacher && game?.phase !== "setup" ? "teacher-proposal-workspace" : ""}`} data-workspace-panel="proposals" hidden={activeTab !== "proposals" || privateVisible}><div className="mp-proposals-heading"><h3 id="mpProposalsTitle">Proposals</h3></div><GenericProposalForm />{game && user && <SubmissionGallery key={identity}/>}</section>
     <div className="mp-main-grid mp-phase-full-width">{game && user && <ResultsPanel key={identity}/>}</div><div className="mp-main-grid mp-phase-full-width">{game?.phase === "corrections" && user && <CorrectionsPanel key={identity}/>}</div>
    </div>
   </section>
   {game && user && <ChatPanel key={identity}/>} {inGame && game && user && <><PhaseMosaic /><PhaseTutorial /></>}
  </section><FeedbackToast />
 </SubmissionReferenceContext.Provider>;
}
