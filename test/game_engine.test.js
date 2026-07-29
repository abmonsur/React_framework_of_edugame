"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const engine = require("../game_engine");

function seededStore() {
  const store = engine.createEmptyStore();
  engine.seedSampleStore(store);
  return store;
}

function userByName(store, username) {
  return store.users.find((user) => user.username === username);
}

function sampleGame(store) {
  return engine.requireGame(store, store.metadata.sampleGameId);
}

test("stage 1 authentication: registers users, hashes passwords, and logs in", () => {
  const store = engine.createEmptyStore();
  const user = engine.registerUser(store, {
    username: "Casey",
    password: "secret123",
    role: "teacher",
  });

  assert.equal(user.username, "casey");
  assert.equal(user.role, "teacher");
  assert.notEqual(store.users[0].passwordHash, "secret123");
  assert.ok(store.users[0].passwordSalt);
  assert.throws(() => engine.registerUser(store, {
    username: "casey",
    password: "secret123",
    role: "teacher",
  }), /already registered/);

  const login = engine.loginUser(store, { username: "casey", password: "secret123" });
  assert.ok(login.token);
  assert.equal(engine.userForToken(store, login.token).id, user.id);
});

test("stage 2 game creation and joining: teachers create join codes and students join", () => {
  const store = engine.createEmptyStore();
  const teacher = engine.registerUser(store, { username: "teacher1", password: "teacher123", role: "teacher" });
  const student = engine.registerUser(store, { username: "student1", password: "student123", role: "student" });
  const game = engine.createGame(store, teacher.id, { title: "Water Cycle" });

  assert.equal(game.phase, engine.PHASES.SETUP);
  assert.match(game.joinCode, /^[A-Z2-9]{6}$/);

  const joined = engine.joinGame(store, student.id, game.joinCode);
  assert.equal(joined.id, game.id);
  assert.equal(joined.players.some((player) => player.id === student.id), true);
  assert.throws(() => engine.createGame(store, student.id, { title: "Bad" }), /Only teachers/);
});

test("stage 3 text and node assignment: students see only assigned setup data", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const maya = userByName(store, "maya");

  const teacherView = engine.getGameView(store, game.id, teacher.id);
  const mayaView = engine.getGameView(store, game.id, maya.id);

  assert.equal(teacherView.sourceTexts.length, 3);
  assert.equal(teacherView.nodes.length, 8);
  assert.deepEqual(mayaView.sourceTexts.map((text) => text.title), ["Factory Spill"]);
  assert.deepEqual(
    mayaView.nodes.map((node) => node.id).sort(),
    ["n-factory", "n-river", "n-spill"],
  );
  assert.equal(mayaView.goldEdges.length, 0);
});

test("stage 4 Phase 1 proposals: proposals are private and must involve owned nodes", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const maya = userByName(store, "maya");
  const liam = userByName(store, "liam");
  const noah = userByName(store, "noah");

  assert.throws(() => engine.addChatMessage(store, game.id, maya.id, { message: "hello" }), /Chat is disabled/);

  const proposal = engine.submitProposal(store, game.id, maya.id, {
    change: {
      action: "add",
      source: "n-spill",
      target: "n-river",
      label: "pollutes",
    },
    rationale: "The spill harms the river.",
  });
  assert.equal(proposal.playerId, maya.id);

  const mayaView = engine.getGameView(store, game.id, maya.id);
  const liamView = engine.getGameView(store, game.id, liam.id);
  assert.equal(mayaView.proposals.length, 1);
  assert.equal(liamView.proposals.length, 0);

  assert.throws(() => engine.submitProposal(store, game.id, noah.id, {
    change: {
      action: "add",
      source: "n-factory",
      target: "n-spill",
      label: "causes",
    },
  }), /at least one node you own/);
});

test("stage 5 Phase 2 round-robin graph: current player executes one own proposal", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const maya = userByName(store, "maya");
  const liam = userByName(store, "liam");

  const proposal = engine.submitProposal(store, game.id, maya.id, {
    change: {
      action: "add",
      source: "n-spill",
      target: "n-river",
      label: "pollutes",
    },
  });
  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.COLLABORATIVE);

  assert.equal(sampleGame(store).turn.order[0], maya.id);
  assert.throws(() => engine.executeProposal(store, game.id, liam.id, proposal.id), /not your turn/);

  const view = engine.executeProposal(store, game.id, maya.id, proposal.id);
  assert.equal(view.proposals.find((item) => item.id === proposal.id).status, "executed");
  assert.equal(view.currentTurnUserId, liam.id);
  assert.ok(view.sharedEdges.some((edge) => edge.label === "pollutes"));

  engine.addChatMessage(store, game.id, liam.id, { message: "I see the added edge." });
  assert.equal(sampleGame(store).chat.length, 1);
});

test("stage 6 graph scoring: precision, recall, F1, wrong labels, reversed edges, and missing edges", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const score = engine.scoreGraph(game.sharedEdges, game.goldEdges);

  assert.equal(score.correctEdgeCount, 3);
  assert.equal(score.playerEdgeCount, 5);
  assert.equal(score.goldEdgeCount, 7);
  assert.equal(score.wronglyLabeledEdgeCount, 1);
  assert.equal(score.reversedEdgeCount, 1);
  assert.equal(score.missingEdgeCount, 4);
  assert.equal(Number(score.precision.toFixed(3)), 0.6);
  assert.equal(Number(score.recall.toFixed(3)), 0.429);
  assert.equal(Number(score.f1.toFixed(3)), 0.5);
});

test("stage 7 corrections and approvals: affected node owners must approve and hints reduce score", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const maya = userByName(store, "maya");
  const liam = userByName(store, "liam");
  const noah = userByName(store, "noah");

  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.SCORING);
  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.CORRECTIONS);
  let view = engine.submitCorrection(store, game.id, maya.id, {
    choiceId: "cc-spill-label",
    optionId: "pollutes",
    hintUsed: true,
  });
  const correction = view.corrections.find((item) => item.choiceId === "cc-spill-label");
  assert.equal(correction.status, "pending");
  assert.deepEqual(correction.requiredApprovals.sort(), [liam.id, maya.id, noah.id].sort());

  view = engine.approveCorrection(store, game.id, liam.id, correction.id);
  assert.equal(view.corrections.find((item) => item.id === correction.id).status, "pending");
  view = engine.approveCorrection(store, game.id, noah.id, correction.id);
  const applied = view.corrections.find((item) => item.id === correction.id);
  assert.equal(applied.status, "applied");
  assert.equal(applied.hintPenalty, 3);
  assert.equal(applied.scoreAwarded, 7);
  assert.equal(view.sharedEdges.find((edge) => edge.id === "e-start-2").label, "pollutes");
});

test("stage 8 final results: final accuracy, hint penalties, team score, and participation are reported", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const maya = userByName(store, "maya");
  const liam = userByName(store, "liam");
  const noah = userByName(store, "noah");

  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.SCORING);
  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.CORRECTIONS);
  let view = engine.submitCorrection(store, game.id, maya.id, {
    choiceId: "cc-spill-label",
    optionId: "pollutes",
    hintUsed: true,
  });
  const correction = view.corrections.find((item) => item.choiceId === "cc-spill-label");
  engine.approveCorrection(store, game.id, liam.id, correction.id);
  engine.approveCorrection(store, game.id, noah.id, correction.id);

  const finalView = engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.FINAL);
  assert.equal(finalView.finalResults.hintPenalties, 3);
  assert.equal(finalView.finalResults.correctionPoints, 7);
  assert.ok(finalView.finalResults.teamScore > 0);
  assert.equal(finalView.finalResults.individualParticipation.length, 3);
  assert.equal(
    finalView.finalResults.individualParticipation.find((entry) => entry.user.id === maya.id).hintsUsed,
    1,
  );
});
