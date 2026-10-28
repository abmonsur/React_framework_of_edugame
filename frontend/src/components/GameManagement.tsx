import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useSession } from "../state/session";
import { useAction } from "../hooks/useAction";
import type { GameSummary } from "../types/contracts";
import { PHASE_LABELS } from "./workspace-model";
import { ErrorMessage } from "./ScreenFeedback";

export function HomeScreen() {
  const { user, api, loadGames } = useSession(); const { pathname } = useLocation(); const navigate = useNavigate(); const action = useAction();
  const [created, setCreated] = useState<string>("");
  // Keep a created shell when ZIP validation/upload fails. Retrying imports into
  // that same shell rather than silently creating duplicate games.
  const attempt = useRef(0);
  useEffect(() => { attempt.current++; setCreated(""); }, [user?.id]);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const title = String(data.get("title") || "MOSAIC GAME").trim(); const file = data.get("zipFile"); const generation = attempt.current;
    void action.run(async () => {
      if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith(".zip")) throw new Error("Choose a SIM ZIP file.");
      const id = created || (await api.games.create(title)).game.id;
      if (generation !== attempt.current) return;
      setCreated(id);
      await api.games.importZip(id, await file.arrayBuffer(), title);
      if (generation !== attempt.current) return;
      setCreated(""); await loadGames(); navigate(`/games/${encodeURIComponent(id)}`);
    });
  }
  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const code = String(new FormData(event.currentTarget).get("joinCode") || "").trim(); const generation = attempt.current;
    void action.run(async () => { if (!code) throw new Error("Enter a game code."); const { game } = await api.games.join(code); if (generation !== attempt.current) return; await loadGames(); navigate(`/games/${encodeURIComponent(game.id)}`); });
  }
  if (!user) return null;
  return <section id="mpHomeView" className="mp-page-view" hidden={pathname !== "/"}><div className="mp-home-action-wrapper">
    {user.role === "teacher" ? <form id="mpCreateGameForm" className="mp-home-action-card mp-create-game-card" onSubmit={create}>
      <div className="mp-home-action-heading"><h2>Create a New Game</h2><span>Set up a new session for your students.</span></div>
      <div className="mp-home-form-fields"><label><span>Game title</span><input name="title" defaultValue="MOSAIC GAME" placeholder="Enter game title" required maxLength={200} /></label>
      <label><span>Game file</span><div className="mp-home-upload"><span className="mp-home-upload-icon" aria-hidden="true">↑</span><span className="mp-home-upload-text"><strong>Upload SIM ZIP</strong><small>Choose your game file (.zip)</small></span><input name="zipFile" type="file" accept="application/zip,.zip" required /></div></label></div>
      <button className="mp-home-primary-action" type="submit" disabled={action.pending}>{action.pending ? "Creating…" : "+ Create Game"}</button>
    </form> : <form id="mpJoinGameForm" className="mp-home-action-card mp-join-game-card" onSubmit={join}>
      <div className="mp-home-action-heading"><h2>Join a Game</h2><span>Enter the game code shared by your teacher.</span></div>
      <div className="mp-home-form-fields"><label><span>Game code</span><input name="joinCode" className="mp-join-code-input" placeholder="RIVER7" autoComplete="off" required /></label></div>
      <button className="mp-home-primary-action" type="submit" disabled={action.pending}>{action.pending ? "Joining…" : "Join Game →"}</button>
    </form>}
  </div><ErrorMessage message={action.error} />{created && action.error && <p>Your game was created. Choose a valid ZIP and retry, or open it from My Games.</p>}</section>;
}
function GameCard({ game }: { game: GameSummary }) {
  const { user } = useSession(); const navigate = useNavigate(); const completed = Boolean(game.completedAt);
  return <article className={`mp-game-card ${completed ? "mp-completed-game-card" : ""}`}><div className="mp-game-card-content">
    <div className="mp-game-card-heading"><div className="mp-game-card-title-group"><h4>{game.title || "MOSAIC Game"}</h4><p className="mp-game-card-phase">{PHASE_LABELS[game.phase]}</p></div><span className={`mp-game-status ${completed ? "mp-game-status-completed" : ""}`}><span className="mp-game-status-dot" aria-hidden="true" />{completed ? "Completed" : "Active"}</span></div>
    <div className="mp-game-card-footer"><span className="mp-game-card-helper">{completed ? (game.completedAt && !Number.isNaN(new Date(game.completedAt).getTime()) ? `Completed ${new Date(game.completedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}` : "Completed session") : user?.role === "teacher" ? "Classroom session" : "Continue your session"}</span><button className="mp-open-game-button" onClick={() => navigate(`/games/${encodeURIComponent(game.id)}`)}>{completed ? "View Results →" : user?.role === "teacher" ? "Open Game →" : "Continue →"}</button></div>
  </div></article>;
}
export function MyGamesScreen() {
  const { games, user, gamesLoading, loadGames } = useSession(); const { pathname } = useLocation(); const action = useAction();
  useEffect(() => { if (user && pathname === "/games") void action.run(loadGames); }, [pathname, user?.id]);
  if (!user) return null;
  const active = games.filter(game => !game.completedAt); const completed = games.filter(game => game.completedAt).sort((a,b) => String(b.completedAt).localeCompare(String(a.completedAt)));
  return <section id="mpMyGamesView" className="mp-page-view" hidden={pathname !== "/games"}>
    {gamesLoading && <p role="status">Loading your games…</p>}<ErrorMessage message={action.error} />{action.error && <button onClick={() => void action.run(loadGames)}>Retry</button>}
    <section className="mp-games-section"><div className="mp-section-heading"><div><p className="mp-section-kicker">CURRENT SESSIONS</p><h2 id="mpGameListTitle">{user.role === "teacher" ? "Active Games" : "Your Active Games"}</h2></div>{active.length > 0 && <span id="mpActiveGameCount" className="mp-count-badge">{active.length} {active.length === 1 ? "Game" : "Games"}</span>}</div><div id="mpGameList" className="mp-game-list">{active.map(game => <GameCard key={game.id} game={game} />)}{!active.length && !gamesLoading && <div className="mp-games-empty"><div className="mp-games-empty-icon" aria-hidden="true">○</div><strong>{user.role === "teacher" ? "No active games" : "You haven't joined a game yet"}</strong><p>{user.role === "teacher" ? "Create a new game to start a classroom session." : "Enter the code from your teacher to join a game."}</p></div>}</div></section>
    <section id="mpPastGamesPanel" className="mp-games-section mp-completed-games-section"><div className="mp-section-heading"><div><p className="mp-section-kicker">HISTORY</p><h2>Completed Games</h2></div></div><div id="mpPastGamesList" className="mp-game-list mp-past-game-list">{completed.map(game => <GameCard key={game.id} game={game} />)}{!completed.length && !gamesLoading && <div className="mp-games-empty"><div className="mp-games-empty-icon" aria-hidden="true">✓</div><strong>No completed games yet</strong><p>Completed MOSAIC sessions will appear here.</p></div>}</div></section>
  </section>;
}
