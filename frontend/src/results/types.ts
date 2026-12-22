import type { GameView, PublicUser } from "../types/contracts";
import type { Edge, Issue } from "../discussion/types";
export interface GraphScore {
  precision?: number; recall?: number; f1?: number; correctEdgeCount?: number; goldEdgeCount?: number;
  edgeAnalyses?: Issue[]; missingEdges?: Issue[];
}
export interface EarnedBadge { key: string; label: string; icon?: string; detail?: string; }
export interface StrengthNote { key: string; label: string; text: string; }
export interface StrengthProfile { strength?: StrengthNote | null; tip?: StrengthNote | null; areas?: Record<string, number>; }
export interface Participation {
  user: PublicUser; proposalsSubmitted?: number; proposalsExecuted?: number;
  correctionsSubmitted?: number; correctionsApplied?: number; approvalsGiven?: number; chatsSent?: number; hintsUsed?: number; discussionsLed?: number;
  badges?: EarnedBadge[]; profile?: StrengthProfile;
}
export interface BadgeAward { key: string; label: string; icon?: string; description: string; criteria?: string; metric: number; winners: PublicUser[]; }
export interface FinalResults {
  phase2Accuracy?: GraphScore; finalGraphAccuracy?: GraphScore;
  hintPenalties?: number; correctionPoints?: number; teamScore?: number;
  individualParticipation?: Participation[];
  badges?: Record<string, BadgeAward>;
}
export interface ResultsGame extends GameView {
  nodes: (GameView["nodes"][number] & { ownerNames?: string[] })[];
  collaborativeReview?: import("./reviewLayout").ReviewScore & {
    analysisIndexes: number[][];
    nodes: ResultsGame["nodes"];
    scenes: import("../puzzle/types").Scene[];
  };
  finalReview?: import("./reviewLayout").ReviewScore & {
    ambiguous: number;
    nodes: ResultsGame["nodes"];
    scenes: import("../puzzle/types").Scene[];
  };
  scoring?: { phase2?: GraphScore | null; final?: GraphScore | null };
  finalResults?: FinalResults | null;
}
export type ResultEdge = Edge & { id: string; discussionMissing?: boolean };
export const laterPhase = (phase: string) => ["scoring_discussion","corrections","final_results"].includes(phase);
export function scoreForPhase(game: ResultsGame) {
  return game.phase === "final_results" ? game.finalResults?.finalGraphAccuracy || game.scoring?.final || null : game.scoring?.phase2 || null;
}
export const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? String(value) : "Unavailable";
export const percent = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? `${Math.round(value * 100)}%` : "Unavailable";
export const statusLabel = (status: string) => ({correct:"Correct", reversed:"Incorrect direction",wrongly_labeled:"Incorrect label",incorrect:"Incorrect",missing:"Missing"} as Record<string,string>)[status] || "";
