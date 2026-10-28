import type { GamePhase, GameView } from "../types/contracts";
export interface Edge { id?: string; source: string; target: string; label: string }
export interface Issue { status?: string; kind?: string; edge: Edge; expected?: Edge; edgeId?: string }
export interface Score { edgeAnalyses: Issue[]; missingEdges: Issue[] }
export interface Message { id: string; userId: string; phase: GamePhase; message: string; createdAt: string }
export interface CorrectionChoice { id: string; prompt: string; status: string; options: { id: string; label: string; hint?: string }[] }
export interface Correction { id: string; requestedBy: string; choiceId: string; status: string; requiredApprovals: string[]; approvals: string[]; hintPenalty: number; scoreAwarded: number }
export interface DiscussionGame extends GameView {
  chat: Message[];
  discussion: { focusEventId: string; leaderUserId: string; updatedAt?: string };
  scoring: { phase2?: Score | null };
  correctionChoices: CorrectionChoice[];
  corrections: Correction[];
}
