"use strict";

// End-of-game strength profiles. Every badge rewards *how well* a student played one part of
// the game, judged against the answer key where one exists, and uses a threshold rather than
// "top player only" so any number of students can earn it. Each student also gets a one-line
// strength summary and one "try next time" tip from their weakest measured area.

const BADGE_DEFINITIONS = Object.freeze({
  sharpReader: {
    label: "Sharp Reader", icon: "📖", dimension: "reading",
    description: "Built an accurate story graph on their own during Initial Proposals.",
    criteria: "Initial proposal scored at least 70% F1 against the answer key.",
  },
  evidenceDetective: {
    label: "Evidence Detective", icon: "🔍", dimension: "evidence",
    description: "Backed their connections with passages from the story — and the evidence pointed the right way.",
    criteria: "At least 80% of proposal connections cited evidence, and at least 60% of those were correct.",
  },
  masterBuilder: {
    label: "Master Builder", icon: "🧱", dimension: "building",
    description: "Added correct connections to the shared board during Collaborative Construction.",
    criteria: "At least 60% of their shared-board moves matched the answer key.",
  },
  fixer: {
    label: "Fixer", icon: "🛠️", dimension: "fixing",
    description: "Spotted mistakes in the shared graph and chose the right correction.",
    criteria: "Made at least one correct correction, with at least half of their corrections correct.",
  },
  independentThinker: {
    label: "Independent Thinker", icon: "🧠", dimension: "independence",
    description: "Solved corrections without leaning on hints.",
    criteria: "At least one correct correction and no hints used.",
  },
  teamPlayer: {
    label: "Team Player", icon: "🤝", dimension: "teamwork",
    description: "Took part across the whole game and supported classmates' work.",
    criteria: "Active in at least 3 of the 4 game stages, and approved a classmate's correction or joined all 4.",
  },
  discussionLeader: {
    label: "Discussion Leader", icon: "💬", dimension: "discussion",
    description: "Helped move the class conversation forward during Scoring and Discussion.",
    criteria: "Sent at least 3 discussion messages, or led the discussion and took part in it.",
  },
});

const DIMENSIONS = Object.freeze({
  reading: { label: "Reading the story", strength: "You read the story closely and turned it into an accurate graph on your own.", tip: "Before placing a piece, reread the sentence it comes from and check who did what to whom." },
  evidence: { label: "Using evidence", strength: "You backed your thinking with the right passages from the story.", tip: "Highlight the exact words in the story that prove each connection — it makes your reasoning easy to check." },
  building: { label: "Building together", strength: "Your moves on the shared board were reliable and accurate.", tip: "On your turn, compare the classmates' proposals first and add the connection with the strongest evidence." },
  fixing: { label: "Fixing mistakes", strength: "You were good at spotting what was wrong and choosing the right fix.", tip: "When correcting, compare all three options against the story before choosing — look closely at direction and label." },
  independence: { label: "Thinking independently", strength: "You worked through problems without needing hints.", tip: "Try one correction without a hint first — you can always check your reasoning in the discussion." },
  teamwork: { label: "Teamwork", strength: "You showed up for every part of the game and supported your team.", tip: "Join in every stage — submit a proposal, take your turn, comment in the discussion, and approve classmates' corrections." },
  discussion: { label: "Discussion", strength: "You helped the class talk through the graph and explain its reasoning.", tip: "Share at least one reason in the discussion: say which connection you think is wrong and why." },
});

const pct = value => `${Math.round(value * 100)}%`;
const ratio = (part, whole) => (whole > 0 ? part / whole : 0);

/**
 * @param helpers {{
 *   hasAnswerKey: boolean,
 *   evidenceEnabled: boolean,
 *   requiresEvidence(slot): boolean,
 *   scoreEdges(edges): { f1: number },           // graph score against the answer key
 *   isCorrectEdge(edge): boolean,               // one edge against the answer key
 *   proposalEdges(proposal): object[],          // graph edges of a submitted proposal
 *   slotEdge(slot): object,                     // graph edge for one puzzle slot
 * }}
 */
function createBadgeAwards() {
  function playerStats(userId, game, helpers) {
    const participation = game.participation?.[userId] || {};
    const proposal = (game.proposals || [])
      .filter(candidate => candidate.playerId === userId)
      .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")))
      .pop() || null;

    const reading = proposal && helpers.hasAnswerKey ? helpers.scoreEdges(helpers.proposalEdges(proposal)).f1 || 0 : null;

    let evidenced = 0, evidencedCorrect = 0, slots = 0;
    const progress = proposal?.metadata?.puzzleProgress;
    if (progress && Array.isArray(progress.slots)) {
      const connections = progress.evidence?.connections || {};
      for (const slot of progress.slots) {
        if (helpers.requiresEvidence && !helpers.requiresEvidence(slot)) continue;
        slots += 1;
        const id = slot.connectionId || JSON.stringify([slot.slotId, slot.pieceId]);
        if (!connections[id]?.length) continue;
        evidenced += 1;
        if (helpers.hasAnswerKey && helpers.isCorrectEdge(helpers.slotEdge(slot))) evidencedCorrect += 1;
      }
    }

    let moves = 0, correctMoves = 0;
    for (const move of game.constructionMoveLog || []) {
      if (move.actorId !== userId || move.undone) continue;
      const added = (move.changes || []).filter(change => change.type === "edge_added" || change.type === "edge_changed");
      if (!added.length) continue;
      moves += 1;
      if (helpers.hasAnswerKey && added.every(change => helpers.isCorrectEdge({ source: change.source, target: change.target, label: change.label }))) correctMoves += 1;
    }

    const corrections = (game.corrections || []).filter(correction => correction.requestedBy === userId && correction.status === "applied");
    const isCorrect = correction => (typeof correction.correct === "boolean" ? correction.correct : (correction.scoreAwarded || 0) + (correction.hintPenalty || 0) >= 10);
    const correctCorrections = corrections.filter(isCorrect).length;
    const noHintCorrect = corrections.filter(correction => isCorrect(correction) && !correction.hintUsed).length;
    const correctionPoints = corrections.reduce((sum, correction) => sum + (correction.scoreAwarded || 0), 0);

    const discussionMessages = (game.chat || []).filter(message => message.userId === userId && message.phase === "scoring_discussion").length;
    const approvals = participation.approvalsGiven || 0;
    const hintsUsed = participation.hintsUsed || 0;
    const discussionsLed = participation.discussionsLed || 0;
    const stages = [
      (participation.proposalsSubmitted || 0) > 0 || Boolean(proposal),
      moves > 0 || (participation.proposalsExecuted || 0) > 0,
      discussionMessages > 0 || discussionsLed > 0,
      (participation.correctionsSubmitted || 0) > 0 || corrections.length > 0 || approvals > 0,
    ].filter(Boolean).length;

    return { reading, slots, evidenced, evidencedCorrect, moves, correctMoves, corrections: corrections.length, correctCorrections, noHintCorrect, correctionPoints, hintsUsed, approvals, discussionMessages, discussionsLed, stages, submitted: Boolean(proposal) };
  }

  function earned(stats, helpers) {
    const awards = [];
    const add = (key, detail) => awards.push({ key, label: BADGE_DEFINITIONS[key].label, icon: BADGE_DEFINITIONS[key].icon, detail });
    if (stats.reading !== null && stats.reading >= 0.7) add("sharpReader", `Your first graph scored ${pct(stats.reading)} against the answer key.`);
    const coverage = ratio(stats.evidenced, stats.slots), evidenceAccuracy = ratio(stats.evidencedCorrect, stats.evidenced);
    if (helpers.evidenceEnabled && helpers.hasAnswerKey && stats.evidenced >= 2 && coverage >= 0.8 && evidenceAccuracy >= 0.6) add("evidenceDetective", `${stats.evidenced} of your ${stats.slots} connections cited the story; ${pct(evidenceAccuracy)} of those were correct.`);
    if (helpers.hasAnswerKey && stats.correctMoves >= 1 && ratio(stats.correctMoves, stats.moves) >= 0.6) add("masterBuilder", `${stats.correctMoves} of your ${stats.moves} shared-board moves were correct.`);
    if (stats.correctCorrections >= 1 && ratio(stats.correctCorrections, stats.corrections) >= 0.5) add("fixer", `${stats.correctCorrections} of your ${stats.corrections} corrections were right (${stats.correctionPoints} points).`);
    if (stats.noHintCorrect >= 1 && stats.hintsUsed === 0) add("independentThinker", `${stats.noHintCorrect} correct correction${stats.noHintCorrect === 1 ? "" : "s"} with no hints.`);
    if (stats.stages >= 3 && (stats.approvals >= 1 || stats.stages === 4)) add("teamPlayer", `Active in ${stats.stages} of 4 game stages${stats.approvals ? ` and approved ${stats.approvals} correction${stats.approvals === 1 ? "" : "s"}` : ""}.`);
    if (stats.discussionMessages >= 3 || (stats.discussionsLed >= 1 && stats.discussionMessages >= 1)) add("discussionLeader", stats.discussionsLed ? `Led the discussion and sent ${stats.discussionMessages} message${stats.discussionMessages === 1 ? "" : "s"}.` : `Sent ${stats.discussionMessages} discussion messages.`);
    return awards;
  }

  /** 0–1 per area, or null when the game gave this student no chance to show it. */
  function dimensions(stats, helpers, game) {
    const anyMoves = (game.constructionMoveLog || []).some(move => !move.undone);
    const anyCorrections = (game.corrections || []).some(correction => correction.status === "applied");
    return {
      reading: stats.reading,
      evidence: helpers.evidenceEnabled && helpers.hasAnswerKey && stats.submitted ? ratio(stats.evidenced, stats.slots) * (stats.evidenced ? ratio(stats.evidencedCorrect, stats.evidenced) : 0) : null,
      building: helpers.hasAnswerKey && (stats.moves || anyMoves) ? ratio(stats.correctMoves, stats.moves) : null,
      fixing: stats.corrections ? ratio(stats.correctCorrections, stats.corrections) : anyCorrections ? 0 : null,
      independence: stats.corrections ? Math.max(0, 1 - ratio(stats.hintsUsed, stats.corrections)) : null,
      teamwork: stats.stages / 4,
      discussion: Math.min(1, stats.discussionMessages / 3),
    };
  }

  function profile(awards, areas) {
    const measured = Object.entries(areas).filter(([, value]) => typeof value === "number");
    const earnedAreas = new Set(awards.map(award => BADGE_DEFINITIONS[award.key].dimension));
    const best = [...measured].sort((a, b) => (Number(earnedAreas.has(b[0])) - Number(earnedAreas.has(a[0]))) || b[1] - a[1])[0];
    const weakest = [...measured].filter(([key]) => key !== best?.[0]).sort((a, b) => a[1] - b[1])[0];
    return {
      strength: best && best[1] > 0 ? { key: best[0], label: DIMENSIONS[best[0]].label, text: DIMENSIONS[best[0]].strength } : null,
      tip: weakest && weakest[1] < 1 ? { key: weakest[0], label: DIMENSIONS[weakest[0]].label, text: DIMENSIONS[weakest[0]].tip } : null,
      areas: Object.fromEntries(measured.map(([key, value]) => [key, Math.round(value * 100) / 100])),
    };
  }

  /**
   * Returns the class-wide award table plus each student's earned badges and profile.
   * `game` supplies players, participation, chat, proposals, corrections and constructionMoveLog.
   */
  function computeBadges(game, helpers) {
    const players = game.players || [];
    const perPlayer = Object.fromEntries(players.map(userId => {
      const stats = playerStats(userId, game, helpers);
      const awards = earned(stats, helpers);
      return [userId, { badges: awards, profile: profile(awards, dimensions(stats, helpers, game)), stats }];
    }));
    const awards = Object.fromEntries(Object.entries(BADGE_DEFINITIONS).map(([key, definition]) => {
      const winnerIds = players.filter(userId => perPlayer[userId].badges.some(badge => badge.key === key));
      return [key, { key, label: definition.label, icon: definition.icon, description: definition.description, criteria: definition.criteria, metric: winnerIds.length, winnerIds }];
    }));
    return { awards, perPlayer };
  }

  return { computeBadges };
}

module.exports = { createBadgeAwards, BADGE_DEFINITIONS, DIMENSIONS };
