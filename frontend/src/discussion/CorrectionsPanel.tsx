import { useSession } from "../state/session";
import { CollaborativeConstructionPanel } from "../collaboration/CollaborativeConstructionPanel";
import type { CollaborationGame } from "../collaboration/types";

export function CorrectionsPanel() {
  const {game,activeTab} = useSession();
  const board = (game as CollaborationGame).correctionBoard;
  return <section id="reactCorrectionsPanel" className="mp-panel" data-native-corrections
    data-workspace-panel="corrections" hidden={activeTab!=="corrections"}>
    <h3>Corrections</h3>
    <p>Use Reading and the original Results to check your graph. Completing a connection passes your turn. To remove a connection and pass the turn, select its event and click ×.
      The last submitted board is scored when the teacher opens Final Results.</p>
    {board ? <CollaborativeConstructionPanel/> : <p role="status">Waiting for the correction board…</p>}
  </section>;
}
