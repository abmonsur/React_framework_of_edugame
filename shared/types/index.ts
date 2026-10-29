export const GAME_PHASES = ["setup", "initial_proposals", "collaborative_construction", "scoring_discussion", "corrections", "final_results"] as const;
export type GamePhase = (typeof GAME_PHASES)[number];
export type UserRole = "teacher" | "student" | "admin";
export interface PublicUser { id: string; username: string; role: UserRole }
export interface GraphNode { id: string; label: string; type?: string; ownerIds?: string[]; ownedByAllStudents?: boolean }
export interface GraphEdge { id: string; source: string; target: string; label: string }
export interface StoryEvidenceSource { id: string; revision: string; offsetUnit: "utf-16"; text: string; available: boolean }
export interface EvidenceExcerpt { sourceId: string; sourceRevision: string; start: number; end: number; text: string }
export interface ConnectionEvidence { version: 1; connections: Record<string, EvidenceExcerpt[]> }
export interface PuzzleProgress { evidence?: ConnectionEvidence; version: number; placedEvents: Array<{ eventId: string; left: string; top: string }>; slots: Array<Record<string, unknown>>; loosePieces: Array<Record<string, unknown>> }
export interface SharedGraphState { id: string; phase: GamePhase; constructionRevision: number; sharedEdges: GraphEdge[]; collaborativePuzzleProgress: Omit<PuzzleProgress, "evidence"> | null; currentTurnUserId: string | null }
export interface RealtimeAck<T = unknown> { ok: boolean; data?: T; error?: string; revision?: number }
export interface ServerToClientEvents {
  "presence:update": (payload: { gameId: string; userIds: string[] }) => void;
  "game:changed": (payload: { gameId: string; revision: number; reason: string }) => void;
  "phase:changed": (payload: { gameId: string; phase: GamePhase; revision: number }) => void;
  "graph:state": (payload: { gameId: string; revision: number; game: SharedGraphState }) => void;
}
export interface ClientToServerEvents {
  "game:join": (payload: { gameId: string }, ack: (result: RealtimeAck) => void) => void;
  "game:leave": (payload: { gameId: string }) => void;
  "graph:update": (payload: { gameId: string; expectedRevision: number; move: Record<string, unknown> }, ack: (result: RealtimeAck) => void) => void;
  "graph:recover": (payload: { gameId: string }, ack: (result: RealtimeAck) => void) => void;
}
