import { nodeLabel, proposalEdges, sameEdge } from "./model";
import { buildProposal } from "../puzzle/model";
import type { CollaborationGame, Edge } from "./types";
import type { Construction } from "./useConstruction";
import type { PuzzleModel } from "../puzzle/types";
export function NodeDetail({ game, nodeId, close, model, controller, userId }: { game: CollaborationGame; nodeId: string; close(): void; model: PuzzleModel | null; controller: Construction; userId: string }) {
  if (!game.nodes.some(node => node.id === nodeId)) return null;
  const touches=(edge: Edge) => edge.source === nodeId || edge.target === nodeId;
  const inShared=(edge: Edge) => game.sharedEdges.some(shared => sameEdge(edge,shared));
  function row(edge: Edge, meta: string, allowed: boolean, origin: "board" | "proposal", index: number) { return <div className="mp-node-move" key={index}><span>{nodeLabel(game,edge.source)} <em>{edge.label}</em> → {nodeLabel(game,edge.target)}</span><small>{meta}</small>{allowed && !model && <button disabled={controller.pending} onClick={() => void controller.execute(edge,origin)}>Execute</button>}</div>; }
  const shared=game.sharedEdges.filter(touches);
  const proposals=proposalEdges(game).filter(entry => touches(entry.edge));
  const board=model ? buildProposal(model,controller.snapshot).changes.map(change => change.edge).filter(touches).filter(edge => game.nodes.some(node => node.id === edge.target)) : [];
  return <div id="reactNodeDetail" className="mp-node-detail"><div className="mp-node-detail-heading"><strong>{nodeLabel(game,nodeId)}</strong><button className="secondary" onClick={close}>Close</button></div><div className="mp-node-detail-section"><h4>On the puzzle board</h4>{shared.length ? shared.map((edge,index) => row(edge,"current",false,"board",index)) : <p>No connections here yet.</p>}</div><div className="mp-node-detail-section"><h4>From proposals</h4>{proposals.length ? proposals.map(({edge,playerId},index) => row(edge,`${game.players.find(player => player.id === playerId)?.username || playerId}${inShared(edge) ? " · already in graph" : ""}`,controller.canEdit && playerId === userId && !inShared(edge),"proposal",index)) : <p>No proposal mentions this node.</p>}</div>{model && <div className="mp-node-detail-section"><h4>From your board</h4>{board.length ? board.map((edge,index) => row(edge,inShared(edge) ? "your board · already in graph" : "your board",controller.canEdit && !inShared(edge),"board",index)) : <p>Your board has no connection involving this node.</p>}</div>}</div>;
}
