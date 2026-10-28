import type { GameView } from "../types/contracts";
import type { Snapshot } from "../puzzle/types";
export interface Edge { id?: string; source: string; target: string; label: string }
export interface Change { type: string; eventId?: string; pieceId?: string; previousPieceId?: string; slotId?: string; mode?: string; source?: string; target?: string; label?: string; edgeId?: string }
export interface Move { sequence: number; actorId: string; actorName: string; requestId?: string; changes: Change[]; undone?: { actorId: string; actorName: string } }
export interface CollaborationGame extends GameView {
  nodes: (GameView["nodes"][number] & { ownerNames?: string[] })[];
  collaborativeRecentMoves: Move[];
  collaborativeConstructionUndoAvailable: boolean;
  proposals: { id: string; playerId: string; status: string; change: { action: string; changes?: ({ edge?: Edge } & Partial<Edge>)[]; edge?: Edge; source?: string; target?: string; label?: string } }[];
}
export interface TurnBody { puzzleProgress: Snapshot | null; boardEdges: Record<string, unknown>[]; constructionRevision: number; requestId: string }
