import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { useSession } from "../state/session";
import { usePhaseMutation } from "../discussion/usePhaseMutation";
import { useAction } from "../hooks/useAction";
import type { GamePhase, PublicUser } from "../types/contracts";
import { PHASES, PHASE_LABELS, COLORS, HELP } from "./workspace-model";
import { ErrorMessage } from "./ScreenFeedback";

export function PlayerRoster({ compact = false }: { compact?: boolean }) {
  const { game, user, api, refresh } = useSession(); const action = useAction(); if (!game) return null;
  const students = game.players.filter(player => player.role === "student");
  const remove = (player: PublicUser) => { if (window.confirm(`Remove ${player.username} from this game?`)) void action.run(async () => { await api.games.removePlayer(game.id, player.id); await refresh(); }); };
  return <><div id={compact ? "mpHeaderPlayersList" : "mpPlayerList"} className={compact ? "mp-header-players-list" : "mp-student-list"}>
    {students.map((player, index) => compact ? <div key={player.id} className="mp-header-player-row"><div className="mp-header-player-avatar" style={{ backgroundColor: COLORS[index % COLORS.length] }}>{player.username.charAt(0).toUpperCase()}</div><div className="mp-header-player-details"><strong>{player.username}</strong><span>Student</span></div></div> : <span key={player.id} className="mp-chip mp-player-chip" style={{ "--player-color": COLORS[index % COLORS.length] } as CSSProperties}><span className="mp-player-color-dot" aria-hidden="true" /><span>{player.username}</span>{user?.role === "teacher" && game.phase === "setup" && <button className="mp-remove-player-button" disabled={action.pending} onClick={() => remove(player)}>Remove</button>}</span>)}
    {!students.length && <p>No students have joined yet.</p>}
  </div><ErrorMessage message={action.error} /></>;
}
export function GameTitle() {
  const { game } = useSession(); const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); }; document.addEventListener("click", close); return () => document.removeEventListener("click", close); }, []);
  if (!game) return null; const count = game.players.filter(p => p.role === "student").length;
  return <div className="mp-game-header-title"><span className="mp-game-header-label">GAME TITLE</span><div className="mp-game-title-row"><strong id="mpGameTitle">{game.title}</strong>{game.phase !== "setup" && <div ref={ref} id="mpHeaderPlayersWrapper" className="mp-header-players-wrapper"><button id="mpHeaderPlayersButton" className="mp-header-players-button" aria-expanded={open} aria-label="View players" onClick={() => setOpen(!open)}><span className="mp-header-single-person" aria-hidden="true" /><span>Players</span><span id="mpHeaderPlayerCount" className="mp-header-player-count">{count}</span><span className="mp-header-players-chevron" aria-hidden="true" /></button><div id="mpHeaderPlayersCard" className="mp-header-players-card" hidden={!open}><div className="mp-header-players-card-header"><div><span id="mpHeaderPlayersSubtitle">{count} {count === 1 ? "student" : "students"} in this game</span></div></div><PlayerRoster compact /></div></div>}</div></div>;
}
export function PhaseProgress() {
  const { game, user } = useSession(); const [dropdown, setDropdown] = useState(false); const [help, setHelp] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { setHelp(Boolean(game)); const timer = setTimeout(() => setHelp(false), 5000); return () => clearTimeout(timer); }, [game?.id, game?.phase]);
  useEffect(() => { const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) { setHelp(false); setDropdown(false); } }; document.addEventListener("click", close); return () => document.removeEventListener("click", close); }, []);
  if (!game) return null; const current = PHASES.indexOf(game.phase); const guidance = HELP[game.phase];
  return <div ref={ref} className="mp-game-header-phase"><span className="mp-game-header-label">CURRENT PHASE</span><div className="mp-current-phase-row">
    <button id="mpPhaseDropdownButton" className="mp-phase-dropdown-button" aria-expanded={dropdown} aria-haspopup="true" onClick={() => setDropdown(!dropdown)}><span id="mpPhaseProgress" className="mp-current-phase"><span className="mp-current-phase-badge">{PHASE_LABELS[game.phase]}</span></span><span className="mp-phase-dropdown-chevron" aria-hidden="true" /></button>
    <div className="mp-phase-help-wrap" onMouseEnter={() => setHelp(true)} onMouseLeave={() => setHelp(false)}><button id="mpPhaseInfoButton" className="mp-phase-info-button" title="About this phase" aria-label="About this phase" aria-expanded={help} aria-controls="mpPhaseHelpPopover" onClick={() => setHelp(!help)}>ⓘ</button><div id="mpPhaseHelpPopover" className="mp-phase-help-popover" role="dialog" aria-labelledby="mpPhaseHelpTitle" hidden={!help}><span className="mp-phase-help-label">CURRENT PHASE</span><strong id="mpPhaseHelpTitle">{PHASE_LABELS[game.phase]}</strong><p id="mpPhaseHelpDescription">{guidance[0]}</p><div className="mp-phase-help-role"><span id="mpPhaseHelpRoleLabel">{user?.role === "teacher" ? "Teacher guidance" : "Your task"}</span><p id="mpPhaseHelpRoleText">{guidance[user?.role === "teacher" ? 1 : 2]}</p></div><button type="button" className="mp-phase-help-walkthrough" onClick={() => { setHelp(false); window.dispatchEvent(new Event("mosaic:phase-tutorial")); }}>Show walkthrough</button></div></div>
    <div id="mpPhaseDropdown" className="mp-phase-dropdown" hidden={!dropdown}>{PHASES.map((phase,index) => <div key={phase} className={`mp-phase-dropdown-item ${index === current ? "current" : index < current ? "completed" : "upcoming"}`}><span className="mp-phase-dropdown-status">{index < current ? "✓" : index === current ? "●" : "○"}</span><div className="mp-phase-dropdown-item-content"><span className="mp-phase-dropdown-number">Phase {index+1}</span><strong>{PHASE_LABELS[phase]}</strong></div>{index === current && <span className="mp-phase-current-label">Current</span>}</div>)}</div>
  </div></div>;
}
export function JoinCode() {
  const { game } = useSession(); const [copied, setCopied] = useState(false); const action = useAction();
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(false), 1500); return () => clearTimeout(timer); }, [copied]);
  if (!game) return null;
  return <div className="mp-game-header-code"><span className="mp-game-header-label">JOIN CODE</span><div className="mp-join-code-display"><strong id="mpJoinCode" className="mp-code">{game.joinCode}</strong><button id="mpCopyJoinCodeButton" className="mp-copy-code-button" title="Copy join code" onClick={() => void action.run(async () => { await navigator.clipboard.writeText(game.joinCode); setCopied(true); })}>{copied ? "Copied ✓" : "⧉"}</button></div><ErrorMessage message={action.error} /></div>;
}
export function TeacherControls() {
  const { game, games, user } = useSession(); const navigate = useNavigate(); const action = usePhaseMutation(); if (!game || user?.role !== "teacher") return null;
  const index = PHASES.indexOf(game.phase);
  const phase = (target: GamePhase) => void action.run("phase", { phase: target });
  return <div id="mpPhaseControlRow" className="mp-game-header-controls">
    {index > 0 && <button id="mpPrevPhaseButton" className="secondary" disabled={action.pending} title={`Go back to ${PHASE_LABELS[PHASES[index-1]]}`} onClick={() => phase(PHASES[index-1])}>← Prev Phase</button>}
    {game.phase === "final_results" && !games.some(summary => summary.id === game.id && summary.completedAt) && <button id="mpEndGameButton" className="mp-end-game-button" disabled={action.pending} onClick={() => { if (window.confirm("End this game? It will move to Completed Games.")) void action.run("end").then(accepted => { if (accepted) navigate("/"); }); }}>End Game</button>}
    {index < PHASES.length-1 && <button id="mpNextPhaseButton" className="mp-next-phase-button" disabled={action.pending} onClick={() => phase(PHASES[index+1])}>Next Phase →</button>}
    <ErrorMessage message={action.error} />
  </div>;
}
