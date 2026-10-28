import type { GamePhase } from "../types/contracts";

export const PHASES: GamePhase[] = ["setup", "initial_proposals", "collaborative_construction", "scoring_discussion", "corrections", "final_results"];
export const PHASE_LABELS: Record<GamePhase, string> = { setup: "Reading", initial_proposals: "Initial Proposals", collaborative_construction: "Collaborative Construction", scoring_discussion: "Scoring and Discussion", corrections: "Corrections", final_results: "Final Results" };
export const TAB_LABELS: Record<string, string> = { source: "Reading", players: "Players", proposals: "Proposals", lenses: "Lenses", shared: "Collaborative Construct", results: "Results", corrections: "Corrections", solution: "Solution Board" };
export const COLORS = ["#0b6b57", "#b7791f", "#2563eb", "#c026d3", "#dc2626", "#0f766e", "#7c3aed", "#4d7c0f"];
export const HELP: Record<GamePhase, [string, string, string]> = {
  setup: ["Prepare for the activity and review the source material.", "Review the game setup, make sure players are ready, then begin Initial Proposals.", "Review the source material and assignments. Wait for the teacher to begin Initial Proposals."],
  initial_proposals: ["Each player creates their own interpretation of the story.", "Monitor student submissions. When everyone has submitted their proposal, move the group to Collaborative Construction.", "Build your own story graph by connecting story elements to events, then submit your proposal."],
  collaborative_construction: ["Compare ideas and work together to create a shared story graph.", "Guide the group as students compare proposals and construct their shared graph.", "Compare proposals, discuss different connections, and work with your group to build the shared story graph."],
  scoring_discussion: ["Review the shared graph and discuss the group's reasoning.", "Review the group's result and guide discussion around the connections and scoring.", "Review the shared graph, discuss the group's choices, and explain the reasoning behind the connections."],
  corrections: ["Review the results and improve the story graph.", "Guide students as they review their results and make final corrections.", "Use the feedback and discussion to identify mistakes and correct the shared story graph."],
  final_results: ["Review the completed activity and final results.", "Review the final graph and results with the group and discuss what they learned.", "Review the final graph, your group's results, and how the completed story compares with your earlier ideas."],
};
