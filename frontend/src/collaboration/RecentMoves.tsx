import { describeChange, playerColor } from "./model";
import type { CollaborationGame, Move } from "./types";
export function MoveCard({ game, move, latest }: { game: CollaborationGame; move: Move; latest: boolean }) {
  const changes = move.changes || [];
  return <li data-sequence={move.sequence} className={`mp-move-card ${latest ? "mp-move-latest" : ""} ${move.undone ? "mp-move-undone" : ""}`}>
    <div className="mp-move-heading"><strong style={{ color: playerColor(game,move.actorId) }}>{move.actorName}</strong>{latest && <span className="mp-move-latest-label">Latest</span>}</div>
    <span className="mp-move-meta">Turn {move.sequence} · {changes.length} accepted {changes.length === 1 ? "change" : "changes"}</span>
    <p className="mp-move-summary">{changes.length ? changes.slice(0,2).map(change => describeChange(game,change)).join("; ") + (changes.length > 2 ? `; +${changes.length-2} more` : "") : "Submitted turn without board changes"}</p>
    {move.undone && <span className="mp-move-undo-status">{move.undone.actorName ? `Undone by ${move.undone.actorName}` : "Undone"}</span>}
    {changes.length > 1 && <details><summary>Change details</summary><ul>{changes.map((change,index) => <li key={index}>{describeChange(game,change)}</li>)}</ul></details>}
  </li>;
}
export function RecentMoves({ game }: { game: CollaborationGame }) {
  const records = [...(game.collaborativeRecentMoves || [])].sort((a,b) => b.sequence-a.sequence);
  return <details id="reactRecentMoves" className="mp-recent-moves"><summary>Recent Moves</summary>{!records.length && <p data-history-empty>No successful turns yet.</p>}<ol aria-label="Recent collaborative moves">{records.map((move,index) => <MoveCard key={move.sequence} game={game} move={move} latest={index === 0}/>)}</ol></details>;
}
