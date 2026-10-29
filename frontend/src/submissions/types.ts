import type { PuzzleProgress } from "@mosaic/shared";
import type { GameView } from "../types/contracts";
import type { Scene } from "../puzzle/types";
import type { Point } from "../puzzle/geometry";
export interface Edge {
    connectionId?: string;
    id: string;
    source: string;
    target: string;
    label: string;
    eventId?: string;
    sourceEventId?: string;
    role?: string;
    targetRole?: string;
}
export interface SubmittedSlot {
    slotId: string;
    role: string;
    label: string;
    relation: string;
    expectedValue?: string;
    filled?: boolean;
    placedArgumentId?: string;
    placedRole?: string;
    placedValue?: string;
    graphNode?: boolean;
    connectedPieceId?: string;
    edgeId?: string;
}
export interface SubmittedEvent {
    id: string;
    order: number;
    trigger: string;
    sceneLabel?: string;
    source_text?: string;
    description?: string;
    slots: SubmittedSlot[];
    position?: {
        left: string;
        top: string;
    } | null;
}
export interface Piece {
    pieceId: string;
    role: string;
    label: string;
    value: string;
    graphNode?: boolean;
    left?: string;
    top?: string;
}
export interface Score {
    precision: number;
    recall: number;
    f1: number;
    correctEdgeCount: number;
    goldEdgeCount: number;
    missingEdgeCount: number;
    incorrectEdgeCount: number;
    reversedEdgeCount: number;
    wronglyLabeledEdgeCount: number;
    scoredAt?: string;
}
export interface Change {
    action: string;
    edge?: Edge;
    edgeId?: string;
    changes?: Change[];
}
export interface Proposal {
    id: string;
    playerId: string;
    createdAt: string;
    executedAt?: string;
    status: string;
    rationale?: string;
    change: Change;
    score?: Score;
    metadata?: {
        argumentModelVersion?: number;
        puzzleProgress?: PuzzleProgress;
        type?: string;
        puzzle?: {
            progress?: PuzzleProgress;
            events: SubmittedEvent[];
            filledCount?: number;
            totalSlots?: number;
        };
    };
}
export interface Alternative {
    id: string;
    type: string;
    label: string;
    meta: string;
    edges: Edge[];
    proposal?: Proposal;
    proposalId?: string;
}
export interface Submission extends Alternative {
    proposal: Proposal;
    playerId: string;
    color: string;
    placements: Placement[];
}
export interface Contributor {
    id: string;
    proposalId: string;
    playerId: string;
    label: string;
    color: string;
}
export interface Placement {
    slotId: string;
    pieceId: string;
    eventId: string;
    mode: string;
    slot: SubmittedSlot;
    piece: Omit<Piece, "pieceId">;
}
export interface PlacementGroup extends Placement {
    key: string;
    contributors: Contributor[];
}
export interface EdgeGroup {
    key: string;
    edge: Edge;
    contributors: Contributor[];
}
export interface ComparisonData {
    alternatives: Alternative[];
    submissions: Submission[];
    placements: PlacementGroup[];
    edgeGroups: EdgeGroup[];
    events: SubmittedEvent[];
    conflicts: number;
    labels: Map<string, string>;
}
export interface IndividualData {
    events: SubmittedEvent[];
    exact: boolean;
    loosePieces: Piece[];
    filled: number;
    total: number;
}
export interface Curve {
    start: Point;
    end: Point;
    controlOne: Point;
    controlTwo: Point;
}
export interface Layout {
    width: number;
    height: number;
    nodeIds: string[];
    positions: Map<string, Point>;
    nodeWidth: number;
    nodeHeight: number;
}
export interface EdgeAnalysis {
    edge: Edge;
    status: string;
}
export interface Analysis {
    sameEdgeCount: number;
    leftDifferentEdgeCount: number;
    rightDifferentEdgeCount: number;
    differentNodeCount: number;
    left: {
        edges: EdgeAnalysis[];
    };
    right: {
        edges: EdgeAnalysis[];
    };
}
export interface Connection extends Edge {
    player: {
        alternative: Alternative;
        playerIndex: number;
        color: string;
    };
}
export interface SubmissionReference {
    describe(gameId: string): ComparisonData;
    individual(gameId: string, proposal: Proposal, selected: boolean): IndividualData | null;
    wrappedLabel(value: string, maxChars?: number, maxLines?: number): string[];
    scene(event: SubmittedEvent): Scene | null;
    nodeLabel(id: string): string;
    edgeLabel(edge: Edge): string;
    userName(id: string): string;
    roleLabel(role: string): string;
    connectionEvent(edge: Connection): SubmittedEvent | null;
    connectionRole(edge: Connection): string;
    eventForNode(id: string): SubmittedEvent | null;
    analyze(left: Alternative, right: Alternative): Analysis;
    evidence(edge: Edge): {
        id: string;
        title: string;
        text: string;
        score: number;
    }[];
    statusLabel(status: string): string;
    visualClass(status: string): string;
    genericLayout(edges: Edge[]): Layout;
    genericCurve(source: Point, target: Point, layout: Layout, index?: number, count?: number): {
        curve: Curve;
        label: Point;
    };
    latestScorable(proposals: Proposal[]): Proposal | null;
    score(gameId: string, proposalId: string, name: string): Promise<void>;
    select(gameId: string, proposalId: string, name: string): Promise<void>;
}
export interface SubmissionGame extends GameView {
    proposals: Proposal[];
}
