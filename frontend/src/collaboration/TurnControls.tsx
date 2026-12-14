import type { CollaborationGame } from "./types";
import type { Construction } from "./useConstruction";
export function TurnControls({ game, controller }: { game: CollaborationGame; controller: Construction }) {
  const waiting=game.players.find(player => player.id === game.currentTurnUserId)?.username || game.currentTurnUserId;
  return <>{controller.ownsTurn && <button id="reactSubmitCollaborativeMoveButton" disabled={controller.pending} onClick={() => void controller.submit()}>Submit move</button>}<span id="reactTurnSummary" className={`mp-badge ${controller.canEdit ? "your-turn" : ""}`}>{controller.pending ? "Submitting…" : controller.canEdit ? "Your turn — build one connection on the shared puzzle board" : waiting ? `Waiting for ${waiting}` : ""}</span></>;
}
