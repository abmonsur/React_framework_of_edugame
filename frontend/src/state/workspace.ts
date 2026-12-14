import type { GamePhase, PublicUser } from "../types/contracts";
export function workspaceTabs(phase: GamePhase, role: PublicUser["role"]) {
    // Keep each phase centred on its one job. Earlier versions surfaced most of
    // the workspace everywhere, which made students hunt through unrelated tabs.
    if (phase === "setup") return role === "teacher" ? ["source", "players"] : ["source"];
    // Reading remains available throughout the game so students can return to the
    // source text while building, discussing, correcting, and reflecting.
    if (phase === "initial_proposals") return role === "teacher" ? ["source", "proposals", "solution"] : ["source", "proposals"];
    if (phase === "collaborative_construction") return ["source", "shared", "lenses"];
    if (phase === "scoring_discussion") return ["source", "results"];
    if (phase === "corrections") return ["source", "corrections", "results"];
    return ["source", "results"];
}
export function defaultTab(phase: GamePhase, tabs: string[]) { const preferred = ({ setup: "source", initial_proposals: "proposals", collaborative_construction: "shared", scoring_discussion: "results", corrections: "corrections", final_results: "results" })[phase]; return tabs.includes(preferred) ? preferred : tabs[0] || ""; }
