import type { CollaborationGame } from "./types";
import type { Construction } from "./useConstruction";
export function TurnControls({ game, teacher, controller }: { game: CollaborationGame; teacher: boolean; controller: Construction }) {
  const waiting=game.players.find(player => player.id === game.currentTurnUserId)?.username || game.currentTurnUserId;
  return <><button id="reactResetConstructionButton" className={`secondary mp-reset-construction-button ${controller.pending ? "mp-btn-loading" : ""}`} disabled={controller.pending || !teacher && game.collaborativeConstructionUndoAvailable === false} onClick={() => void controller.reset()}>{teacher ? "Reset Board" : "Undo last move"}</button>{controller.ownsTurn && <button id="reactSubmitCollaborativeMoveButton" disabled={controller.pending} onClick={() => void controller.submit()}>Submit move</button>}<span id="reactTurnSummary" className={`mp-badge ${controller.canEdit ? "your-turn" : ""}`}>{controller.pending ? "Submitting…" : controller.canEdit ? "Your turn — build one connection on the shared puzzle board" : waiting ? `Waiting for ${waiting}` : ""}</span></>;
}
