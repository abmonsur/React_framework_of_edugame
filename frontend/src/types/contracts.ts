import type { GamePhase, GraphEdge, GraphNode, PublicUser, PuzzleProgress } from "@mosaic/shared";
export type { PublicUser, GamePhase, PuzzleProgress };
export interface Credentials { username: string; password: string }
export interface Registration extends Credentials { role: "teacher" | "student" }
export interface AuthResult { token: string; user: PublicUser }
export interface GameSummary { id: string; title: string; joinCode: string; phase: GamePhase; completedAt?: string | null }
// Opaque feature payloads receive detailed types with their native React screens.
export interface GameView extends GameSummary {
  puzzleData?: import("../puzzle/types").PuzzleData | null;
  sourceTexts: { id: string; title: string; body: string }[];
  teacherId: string; players: PublicUser[]; nodes: GraphNode[]; sharedEdges: GraphEdge[];
  currentTurnUserId: string | null; constructionRevision: number;
  puzzleProgress: PuzzleProgress | null; collaborativePuzzleProgress: PuzzleProgress | null;
  [field: string]: unknown;
}
export interface GameResult { game: GameView }
export interface RequestOptions {
  method?: string; body?: unknown; rawBody?: BodyInit; contentType?: string;
  headers?: HeadersInit; ifNoneMatch?: string; signal?: AbortSignal; token?: string;
}
export interface ApiResult<T> { data: T; etag: string; notModified: boolean }
