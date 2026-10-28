import type { GamePhase, PublicUser } from "../types/contracts";
export function workspaceTabs(phase: GamePhase, role: PublicUser["role"]) {
    const base = phase === "setup" ? ["source", "players"] : phase === "initial_proposals" ? ["source", "proposals"] : phase === "collaborative_construction" ? ["source", "proposals", "shared", "lenses"] : phase === "corrections" ? ["source", "proposals", "shared", "lenses", "results", "corrections"] : ["source", "proposals", "shared", "lenses", "results"];
    return role === "teacher" ? [...base, "solution"] : base;
}
export function defaultTab(phase: GamePhase, tabs: string[]) { const preferred = ({ setup: "source", initial_proposals: "proposals", collaborative_construction: "shared", scoring_discussion: "results", corrections: "corrections", final_results: "results" })[phase]; return tabs.includes(preferred) ? preferred : tabs[0] || ""; }
