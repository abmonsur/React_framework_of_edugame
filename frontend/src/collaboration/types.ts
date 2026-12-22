import type { GameView } from "../types/contracts";
import type { PuzzleData, Snapshot } from "../puzzle/types";
export interface Edge { id?: string; source: string; target: string; label: string }
export interface Change { type: string; eventId?: string; pieceId?: string; previousPieceId?: string; slotId?: string; mode?: string; source?: string; target?: string; label?: string; edgeId?: string }
export interface Move { sequence: number; actorId: string; actorName: string; requestId?: string; changes: Change[]; undone?: { actorId: string; actorName: string } }
export interface CollaborationGame extends GameView {
  correctionBoard?: { progress:Snapshot; puzzleData:PuzzleData; generic:boolean; moves:number };
  nodes: (GameView["nodes"][number] & { ownerNames?: string[] })[];
  collaborativeRecentMoves: Move[];
  collaborativeConstructionUndoAvailable: boolean;
  proposals: { id: string; playerId: string; status: string; change: { action: string; changes?: ({ edge?: Edge } & Partial<Edge>)[]; edge?: Edge; source?: string; target?: string; label?: string } }[];
}
export interface TurnBody { correctionTurn?: boolean; customEvents?: {id:string;trigger:string}[]; puzzleProgress: Snapshot; removeEventId?: string; constructionRevision: number; requestId: string }
