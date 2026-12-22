import type { CollaborationGame } from "./types";
import type { Construction } from "./useConstruction";

export function TurnControls({ game, controller }: { game: CollaborationGame; controller: Construction }) {
  const waiting = game.players.find(p=>p.id===game.currentTurnUserId)?.username || game.currentTurnUserId;
  const { turn, canEdit, pending } = controller;
  const retry = typeof turn==="object" || turn==="complete";
  const instruction = game.correctionBoard ? "Edit or remove one connection" : "Build or remove one connection";
  return <>
    {canEdit && retry &&
      <button className="collaboration-turn-action" onClick={()=>void controller.submit()}>Retry saving</button>}
    {canEdit && (retry || controller.error) &&
      <button className="secondary" onClick={controller.discard}>Undo draft</button>}
    <span id="reactTurnSummary" className={`mp-badge ${canEdit ? "your-turn" : ""}`} role="status">
      {pending ? "Saving…" : canEdit ? `Your turn — ${instruction}` :
        waiting ? `Waiting for ${waiting}` : ""}
    </span>
  </>;
}
