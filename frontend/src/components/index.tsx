import type { PropsWithChildren } from "react";
type ShellProps = PropsWithChildren<{ className?: string }>;
const shell = (name: string) => ({ children, className = "" }: ShellProps) => <section className={className} data-component={name}>{children}</section>;

// Stable React boundaries for the staged DOM-to-React migration. The compatibility
// host currently renders the proven internals; new work can replace one boundary at a time.
export const GameBoard = shell("GameBoard");
export const PuzzlePiece = shell("PuzzlePiece");
export const GraphNode = shell("GraphNode");
export const GraphEdge = shell("GraphEdge");
export const LensViewer = shell("LensViewer");
export const PlayerDashboard = shell("PlayerDashboard");
export const TeamLobby = shell("TeamLobby");
export const CollaborativeGraph = shell("CollaborativeGraph");
export const ScorePanel = shell("ScorePanel");
export const TeacherDashboard = shell("TeacherDashboard");
export const GameTutorial = shell("GameTutorial");
