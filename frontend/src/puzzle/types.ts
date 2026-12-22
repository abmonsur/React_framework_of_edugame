import type { StoryEvidenceSource } from "@mosaic/shared";
import type { PuzzleProgress as Progress } from "../types/contracts";
export interface PuzzleEvent { id: string; order: number; trigger: string; description?: string; source_text?: string; scene_index: number; agent?: string[]; patient?: string[]; location?: string; time?: string }
/** A reusable label that can be dropped onto any arrow. */
export interface PuzzleEdgePiece { id: string; value: string }
export interface Scene { id: string; order: number; title: string; text?: string; image_data_url?: string; image_url?: string; image_path?: string; image_blob?: Blob }
export interface SemanticArgument { id: string; value: string; normalizedValue: string; occurrences: { id: string; eventId: string; role: string }[] }
export interface PuzzleData { boardPieces?: {id:string;value:string;role?:string}[]; evidenceModelVersion?: 1; evidenceSource?: StoryEvidenceSource; evidenceRequiredPieceIds?: string[]; argumentModelVersion?: 2; semanticArguments?: SemanticArgument[]; /** Optional game-authored words or phrases for arrow labels. */ edgePieces?: PuzzleEdgePiece[]; title?: string; story?: string; events: PuzzleEvent[]; scenes?: Scene[] }
export interface Argument { id: string; eventId: string; eventOrder: number; role: string; label: string; value: string; isDistractor?: boolean; sourceArgumentId?: string; occurrences?: SemanticArgument["occurrences"]; semantic?: boolean }
export interface Slot { slotId: string; pieceId: string; mode: "placed" | "connected"; relationPieceId?: string; anchorX?: number; anchorY?: number; [key: string]: unknown }
export interface Snapshot extends Progress { customEvents?: {id:string;trigger:string}[]; pendingLinks?: {a:string; b:string}[]; slots: Slot[]; loosePieces: { pieceId: string; left: string; top: string; [key: string]: unknown }[] }
export interface PuzzleModel { data: PuzzleData; arguments: Argument[]; pieces: Argument[]; edgePieces: PuzzleEdgePiece[] }
export interface Connector { argumentId: string; x: number; y: number }
export interface Geometry { viewBox: string; edges: { id: string; d: string; label: { x: number; y: number }; end: { x: number; y: number } }[] }
export interface Viewport { layout(): void; dispose(): void; zoom(): number; setZoom(value: number, options?: Record<string, unknown>): void; interaction(active: boolean): boolean | void }
export interface PuzzleSubmissionHandle { flush(): Promise<Progress>; proposal(snapshot?: Progress): ReturnType<typeof import("./model").buildProposal> }
