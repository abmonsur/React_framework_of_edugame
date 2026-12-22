"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const engine = require("../game_engine");
const { gameDataFromZip } = require("../zip_import");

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

function makeStoredZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  Object.entries(files).forEach(([name, content]) => {
    const nameBuffer = Buffer.from(name);
    const data = Buffer.from(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(0, 10);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuffer, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(0, 12);
    central.writeUInt32LE(0, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuffer);
    offset += local.length + nameBuffer.length + data.length;
  });

  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(Object.keys(files).length, 8);
  eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, eocd]);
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
  store.sessions[0].expiresAt = new Date(Date.now() - 1000).toISOString();
  assert.equal(engine.userForToken(store, login.token), null);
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

test("stage 2 player management: teachers can remove students from games", () => {
  const store = engine.createEmptyStore();
  const teacher = engine.registerUser(store, { username: "teacher2", password: "teacher123", role: "teacher" });
  const student = engine.registerUser(store, { username: "student2", password: "student123", role: "student" });
  const other = engine.registerUser(store, { username: "student3", password: "student123", role: "student" });
  const game = engine.createGame(store, teacher.id, { title: "Roster cleanup" });

  engine.joinGame(store, student.id, game.joinCode);
  engine.joinGame(store, other.id, game.joinCode);
  engine.addSourceText(store, game.id, teacher.id, {
    title: "Assigned",
    body: "Assigned reading.",
    assignedUserIds: [student.id, other.id],
  });
  engine.addGraphNode(store, game.id, teacher.id, {
    id: "n-action",
    label: "Action",
    ownerIds: [student.id, other.id],
  });
  engine.addGraphNode(store, game.id, teacher.id, {
    id: "n-target",
    label: "Target",
    ownerIds: [student.id],
  });
  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.INITIAL);
  engine.submitProposal(store, game.id, student.id, {
    action: "add",
    source: "n-action",
    target: "n-target",
    label: "causes",
  });

  const view = engine.removePlayer(store, game.id, teacher.id, student.id);
  const rawGame = engine.requireGame(store, game.id);
  assert.equal(view.players.some((player) => player.id === student.id), false);
  assert.equal(view.players.some((player) => player.id === other.id), true);
  assert.equal(rawGame.sourceTexts[0].assignedUserIds.includes(student.id), false);
  assert.equal(rawGame.nodes.some((node) => node.ownerIds.includes(student.id)), false);
  assert.equal(rawGame.proposals.some((proposal) => proposal.playerId === student.id), false);
  assert.equal(rawGame.participation[student.id], undefined);
  assert.throws(() => engine.getGameView(store, game.id, student.id), /not in this game/);
  assert.throws(() => engine.removePlayer(store, game.id, student.id, other.id), /Only this game's teacher/);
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

test("stage 5 teacher chat moderation: teacher can delete chat but students cannot", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const maya = userByName(store, "maya");
  const liam = userByName(store, "liam");

  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.COLLABORATIVE);
  const chat = engine.addChatMessage(store, game.id, liam.id, { message: "Please remove this." });

  assert.throws(() => {
    engine.deleteChatMessage(store, game.id, maya.id, chat.id);
  }, /Only this game's teacher/);
  assert.equal(sampleGame(store).chat.length, 1);

  const view = engine.deleteChatMessage(store, game.id, teacher.id, chat.id);
  assert.equal(view.deletedChatId, chat.id);
  assert.equal(sampleGame(store).chat.length, 0);
  assert.equal(view.game.chat.length, 0);
  assert.throws(() => {
    engine.deleteChatMessage(store, game.id, teacher.id, chat.id);
  }, /Chat message not found/);
});

test("stage 5 teacher view: proposals retain each student's submitted work", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const maya = userByName(store, "maya");
  const liam = userByName(store, "liam");

  engine.submitProposal(store, game.id, maya.id, {
    change: {
      action: "add",
      source: "n-spill",
      target: "n-river",
      label: "pollutes",
    },
  });
  engine.submitProposal(store, game.id, liam.id, {
    change: {
      action: "add",
      source: "n-cleanup",
      target: "n-river",
      label: "restores",
    },
  });

  const teacherView = engine.getGameView(store, game.id, teacher.id);
  assert.equal(teacherView.proposals.length, 2);
  assert.deepEqual(
    teacherView.proposals.map((proposal) => proposal.playerId).sort(),
    [liam.id, maya.id].sort(),
  );
  assert.equal(teacherView.proposals.find((proposal) => proposal.playerId === maya.id).change.edge.label, "pollutes");
  assert.equal(teacherView.proposals.find((proposal) => proposal.playerId === liam.id).change.edge.label, "restores");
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

test("stage 6 discussion focus: scoring assigns a leader without starting discussion", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const maya = userByName(store, "maya");
  const liam = userByName(store, "liam");
  const noah = userByName(store, "noah");

  const scoringView = engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.SCORING);
  assert.equal(scoringView.discussion.focusEventId, "");
  assert.equal(scoringView.discussion.connectionIndex, undefined);
  assert.equal(scoringView.discussion.leaderUserId, maya.id);

  const leaderView = engine.updateDiscussionFocus(store, game.id, maya.id, { focusEventId: "n-fish" });
  assert.equal(leaderView.discussion.focusEventId, "n-fish");
  assert.equal(leaderView.discussion.leaderUserId, liam.id);

  assert.throws(
    () => engine.updateDiscussionFocus(store, game.id, noah.id, { focusEventId: "n-spill" }),
    /Only the teacher or current discussion leader/,
  );

  const teacherView = engine.updateDiscussionFocus(store, game.id, teacher.id, { focusEventId: "n-spill", leaderUserId: noah.id });
  assert.equal(teacherView.discussion.focusEventId, "n-spill");
  assert.equal(teacherView.discussion.leaderUserId, noah.id);
});

// Persisted pre-board games used predefined corrections. Exercise those legacy
// engine methods separately from the new phase transition and its turn API.
function legacyCorrectionSession(game) {
  game.phase = engine.PHASES.CORRECTIONS;
  game.turn = {phase:game.phase, order:game.players.slice(), index:0};
}

test("legacy stage 7 corrections and approvals: affected node owners must approve and hints reduce score", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const maya = userByName(store, "maya");
  const liam = userByName(store, "liam");
  const noah = userByName(store, "noah");

  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.SCORING);
  legacyCorrectionSession(game);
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
  assert.equal(game.sharedEdges.find((edge) => edge.id === "e-start-2").label, "pollutes");
  const teacherView = engine.getGameView(store, game.id, teacher.id);
  assert.equal(teacherView.sharedEdges.find(edge => edge.id === "e-start-2").label,"pollutes");
  assert.equal(view.scoring.phase2.connections.find(c=>c.eventId==="e-start-2").action,"protects");
  assert.deepEqual(teacherView.collaborativeReview.connections,view.scoring.phase2.connections);
  assert.equal(view.currentTurnUserId,liam.id);
  assert.deepEqual(view.goldEdges,[]);
  assert.equal(view.corrections[0].correct,undefined);
  assert.deepEqual(view.correctionChoices,[]);
});

test("stage 8 final results: final accuracy, hint penalties, team score, and participation are reported", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const maya = userByName(store, "maya");
  const liam = userByName(store, "liam");
  const noah = userByName(store, "noah");

  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.SCORING);
  legacyCorrectionSession(game);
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

test("stage 9 ZIP import: teacher ZIP builds multiplayer data visible to students by join code", () => {
  const store = engine.createEmptyStore();
  const teacher = engine.registerUser(store, { username: "zipteacher", password: "teacher123", role: "teacher" });
  const student = engine.registerUser(store, { username: "zipstudent", password: "student123", role: "student" });
  const created = engine.createGame(store, teacher.id, { title: "ZIP game" });
  const zip = makeStoredZip({
    "story.txt": "A gardener plants seeds in the school garden.",
    "events.json": JSON.stringify({
      events: [
        {
          id: "planting",
          trigger: "plants",
          sentence: "A gardener plants seeds in the school garden.",
          agent: ["gardener"],
          patient: ["seeds"],
          location: "school garden",
          time: "spring",
          image_index: 0,
        },
      ],
    }),
    "images/scene_01.png": "not really an image, but counted as an image entry",
  });
  const importedData = gameDataFromZip(zip, { title: "Imported class graph" });
  const { imported } = engine.importGameData(store, created.id, teacher.id, importedData);

  assert.equal(imported.eventCount, 1);
  assert.equal(imported.sourceTextCount, 1);
  assert.equal(imported.nodeCount, 5);
  assert.equal(imported.goldEdgeCount, 4);
  assert.equal(imported.startingEdgeCount, 0);
  assert.equal(imported.imageCount, 1);

  const joined = engine.joinGame(store, student.id, created.joinCode);
  assert.equal(joined.sourceTexts.length, 1);
  assert.equal(joined.nodes.length, 5);
  assert.equal(joined.puzzleData.events.length, 1);
  assert.equal(joined.puzzleData.story, "A gardener plants seeds in the school garden.");
  assert.match(joined.puzzleData.scenes[0].image_data_url, /^data:image\/png;base64,/);
  assert.equal(joined.goldEdges.length, 0);

  engine.setGamePhase(store, created.id, teacher.id, engine.PHASES.INITIAL);
  const proposal = engine.submitProposal(store, created.id, student.id, {
    change: {
      action: "add",
      source: "planting:action",
      target: "planting:agent",
      label: "does",
    },
  });
  assert.equal(proposal.playerId, student.id);
});

test("teacher selects which imported puzzle pieces require evidence", () => {
  const store = engine.createEmptyStore();
  const teacher = engine.registerUser(store, { username: "evidenceteacher", password: "teacher123", role: "teacher" });
  const created = engine.createGame(store, teacher.id, { title: "Selective evidence", argumentModelVersion: 2 });
  const { game } = engine.importGameData(store, created.id, teacher.id, {
    title: "Selective evidence",
    story: "A gardener plants seeds.",
    events: [{ id: "planting", order: 0, trigger: "plants", agent: ["gardener"], patient: ["seeds"] }],
  });
  assert.deepEqual(game.puzzleData.evidenceRequiredPieceIds, []);
  const pieceId = game.puzzleData.semanticArguments.find(piece => piece.value === "gardener").id;
  const configured = engine.configureEvidenceRequirements(store, created.id, teacher.id, { pieceIds: [pieceId] });
  assert.deepEqual(configured.puzzleData.evidenceRequiredPieceIds, [pieceId]);
  assert.throws(() => engine.configureEvidenceRequirements(store, created.id, teacher.id, { pieceIds: ["unknown"] }), /unknown puzzle piece/);
  engine.setGamePhase(store, created.id, teacher.id, engine.PHASES.INITIAL);
  assert.throws(() => engine.configureEvidenceRequirements(store, created.id, teacher.id, { pieceIds: [] }), /only be changed during setup/);
});

test("stage 9 puzzle graph proposal: one student board submission can contain multiple edges", () => {
  const store = engine.createEmptyStore();
  const teacher = engine.registerUser(store, { username: "boardteacher", password: "teacher123", role: "teacher" });
  const student = engine.registerUser(store, { username: "boardstudent", password: "student123", role: "student" });
  const created = engine.createGame(store, teacher.id, { title: "Board proposal game" });
  const zip = makeStoredZip({
    "story.txt": "A gardener plants seeds in the school garden.",
    "events.json": JSON.stringify({
      events: [
        {
          id: "planting",
          trigger: "plants",
          sentence: "A gardener plants seeds in the school garden.",
          agent: ["gardener"],
          patient: ["seeds"],
          location: "school garden",
          time: "spring",
          image_index: 0,
        },
      ],
    }),
  });

  engine.importGameData(store, created.id, teacher.id, gameDataFromZip(zip, { title: "Board proposal game" }));
  engine.joinGame(store, student.id, created.joinCode);
  engine.setGamePhase(store, created.id, teacher.id, engine.PHASES.INITIAL);

  const firstProposal = engine.submitProposal(store, created.id, student.id, {
    change: {
      action: "batch",
      changes: [
        {
          action: "add",
          edge: { source: "planting:action", target: "planting:agent", label: "does" },
        },
      ],
    },
    metadata: {
      type: "puzzle-board",
      placedCount: 1,
      totalSlots: 4,
    },
  });

  const proposal = engine.submitProposal(store, created.id, student.id, {
    change: {
      action: "batch",
      changes: [
        {
          action: "add",
          edge: { source: "planting:action", target: "planting:agent", label: "does" },
        },
        {
          action: "add",
          edge: { source: "planting:action", target: "planting:patient", label: "acts on" },
        },
      ],
    },
    metadata: {
      type: "puzzle-board",
      placedCount: 2,
      totalSlots: 4,
    },
  });
  assert.notEqual(proposal.id, firstProposal.id);
  assert.equal(proposal.change.action, "batch");
  assert.equal(proposal.change.changes.length, 2);
  assert.equal(proposal.metadata.type, "puzzle-board");

  const teacherView = engine.getGameView(store, created.id, teacher.id);
  assert.equal(teacherView.proposals.length, 1);
  assert.equal(teacherView.proposals[0].id, proposal.id);
  assert.equal(teacherView.proposals[0].playerId, student.id);
  assert.equal(teacherView.proposals[0].change.changes.length, 2);
  assert.equal(teacherView.participation[student.id].proposalsSubmitted, 1);

  const scoredView = engine.scoreProposal(store, created.id, teacher.id, proposal.id);
  const scoredProposal = scoredView.proposals.find((item) => item.id === proposal.id);
  assert.equal(scoredProposal.score.correctEdgeCount, 2);
  assert.equal(scoredProposal.score.playerEdgeCount, 2);
  assert.equal(scoredProposal.score.goldEdgeCount, 4);
  assert.equal(Number(scoredProposal.score.precision.toFixed(3)), 1);
  assert.equal(Number(scoredProposal.score.recall.toFixed(3)), 0.5);
  assert.equal(Number(scoredProposal.score.f1.toFixed(3)), 0.667);
  assert.equal(scoredProposal.score.nodeScores.find((nodeScore) => nodeScore.nodeId === "planting:action").score, 0.5);
  assert.equal(scoredProposal.score.nodeScores.find((nodeScore) => nodeScore.nodeId === "planting:agent").score, 1);
  assert.equal(scoredProposal.score.nodeScores.find((nodeScore) => nodeScore.nodeId === "planting:time").score, 0);
  assert.throws(() => engine.scoreProposal(store, created.id, student.id, proposal.id), /Only this game's teacher/);

  engine.setGamePhase(store, created.id, teacher.id, engine.PHASES.COLLABORATIVE);
  const executed = engine.executeProposal(store, created.id, student.id, proposal.id);
  assert.equal(executed.sharedEdges.length, 2);
  assert.equal(executed.proposals[0].status, "executed");
});

test("stage 9 puzzle proposal execution preserves shared loose-piece alignment", () => {
  const store = engine.createEmptyStore();
  const teacher = engine.registerUser(store, { username: "alignmentteacher", password: "teacher123", role: "teacher" });
  const student = engine.registerUser(store, { username: "alignmentstudent", password: "student123", role: "student" });
  const created = engine.createGame(store, teacher.id, { title: "Alignment proposal game" });
  const zip = makeStoredZip({
    "story.txt": "A gardener plants seeds in the school garden.",
    "events.json": JSON.stringify({
      events: [
        {
          id: "planting",
          trigger: "plants",
          sentence: "A gardener plants seeds in the school garden.",
          agent: ["gardener"],
          patient: ["seeds"],
          location: "school garden",
          time: "spring",
          image_index: 0,
        },
      ],
    }),
  });

  engine.importGameData(store, created.id, teacher.id, gameDataFromZip(zip, { title: "Alignment proposal game" }));
  engine.joinGame(store, student.id, created.joinCode);
  engine.setGamePhase(store, created.id, teacher.id, engine.PHASES.INITIAL);

  const proposal = engine.submitProposal(store, created.id, student.id, {
    change: {
      action: "batch",
      changes: [
        {
          action: "add",
          edge: { source: "planting:action", target: "planting:agent", label: "does" },
        },
        {
          action: "add",
          edge: { source: "planting:action", target: "planting:patient", label: "acts on" },
        },
      ],
    },
    metadata: {
      type: "puzzle-board",
      placedCount: 2,
      totalSlots: 4,
      puzzleProgress: {
        version: 2,
        placedEvents: [{ eventId: "planting", left: "240px", top: "120px" }],
        slots: [
          { slotId: "planting:agent", pieceId: "planting:agent", mode: "connected" },
          { slotId: "planting:patient", pieceId: "planting:patient", mode: "connected" },
        ],
        loosePieces: [{ pieceId: "planting:agent", left: "680px", top: "210px" }, {pieceId:"planting:patient",left:"180px",top:"210px"}],
      },
    },
  });

  engine.setGamePhase(store, created.id, teacher.id, engine.PHASES.COLLABORATIVE);
  const executed = engine.executeProposal(store, created.id, student.id, proposal.id);
  assert.equal(executed.sharedEdges.length, 2);
  assert.deepEqual(
    executed.collaborativePuzzleProgress.slots.map((slot) => [slot.slotId, slot.pieceId, slot.mode]).sort(),
    [
      ["planting:agent", "planting:agent", "connected"],
      ["planting:patient", "planting:patient", "connected"],
    ],
  );
  assert.equal(executed.collaborativePuzzleProgress.placedEvents[0].left, "240px");
  assert.equal(executed.collaborativePuzzleProgress.placedEvents[0].top, "120px");
  assert.deepEqual(executed.collaborativePuzzleProgress.loosePieces, [
    { pieceId: "planting:agent", left: "680px", top: "210px" },
    {pieceId:"planting:patient",left:"180px",top:"210px"},
  ]);
});

test("stage 9 puzzle proposal: submitted puzzle can be reviewed even without graph edges", () => {
  const store = engine.createEmptyStore();
  const teacher = engine.registerUser(store, { username: "puzzleteacher", password: "teacher123", role: "teacher" });
  const student = engine.registerUser(store, { username: "puzzlestudent", password: "student123", role: "student" });
  const created = engine.createGame(store, teacher.id, { title: "Puzzle-only proposal game" });

  engine.joinGame(store, student.id, created.joinCode);
  engine.setGamePhase(store, created.id, teacher.id, engine.PHASES.INITIAL);

  const proposal = engine.submitProposal(store, created.id, student.id, {
    change: {
      action: "batch",
      changes: [],
    },
    metadata: {
      type: "puzzle-board",
      puzzle: {
        filledCount: 1,
        totalSlots: 4,
        events: [{
          id: "event-1",
          order: 0,
          trigger: "plants",
          slots: [{
            slotId: "event-1:agent",
            role: "agent",
            relation: "does",
            placedValue: "extra puzzle piece",
            filled: true,
            graphNode: false,
          }],
        }],
      },
    },
  });

  assert.equal(proposal.change.action, "batch");
  assert.equal(proposal.change.changes.length, 0);
  assert.equal(proposal.metadata.puzzle.events[0].slots[0].placedValue, "extra puzzle piece");

  const teacherView = engine.getGameView(store, created.id, teacher.id);
  assert.equal(teacherView.proposals.length, 1);
  assert.equal(teacherView.proposals[0].metadata.puzzle.filledCount, 1);
});

test("stage 9 puzzle progress: each teacher and student has saved board progress", () => {
  const store = engine.createEmptyStore();
  const teacher = engine.registerUser(store, { username: "progressteacher", password: "teacher123", role: "teacher" });
  const student = engine.registerUser(store, { username: "progressstudent", password: "student123", role: "student" });
  const created = engine.createGame(store, teacher.id, { title: "Progress game" });
  const zip = makeStoredZip({
    "story.txt": "A gardener plants seeds in the school garden.",
    "events.json": JSON.stringify({
      events: [
        {
          id: "planting",
          trigger: "plants",
          agent: ["gardener"],
          patient: ["seeds"],
          location: "school garden",
          time: "spring",
        },
      ],
    }),
  });

  engine.importGameData(store, created.id, teacher.id, gameDataFromZip(zip, { title: "Progress game" }));
  engine.joinGame(store, student.id, created.joinCode);

  const teacherProgress = engine.savePuzzleProgress(store, created.id, teacher.id, {
    progress: {
      placedEvents: [{ eventId: "planting", left: "32px", top: "48px" }],
      slots: [{ slotId: "planting:agent", pieceId: "planting:patient" }],
      loosePieces: [{ pieceId: "planting:location", left: "24px", top: "70px" }],
    },
  });
  const studentProgress = engine.savePuzzleProgress(store, created.id, student.id, {
    progress: {
      slots: [{ slotId: "planting:patient", pieceId: "planting:agent" }],
      loosePieces: [],
    },
  });

  assert.equal(teacherProgress.slots[0].pieceId, "planting:patient");
  assert.equal(teacherProgress.placedEvents[0].eventId, "planting");
  assert.equal(teacherProgress.placedEvents[0].left, "32px");
  assert.equal(studentProgress.slots[0].pieceId, "planting:agent");
  assert.equal(engine.getPuzzleProgress(store, created.id, teacher.id).slots[0].slotId, "planting:agent");
  assert.equal(engine.getPuzzleProgress(store, created.id, student.id).slots[0].slotId, "planting:patient");

  const teacherView = engine.getGameView(store, created.id, teacher.id);
  assert.equal(teacherView.puzzleProgress.slots[0].pieceId, "planting:patient");
  assert.equal(teacherView.puzzleProgressByUser[teacher.id].slots[0].pieceId, "planting:patient");
  assert.equal(teacherView.puzzleProgressByUser[student.id].slots[0].pieceId, "planting:agent");

  const studentView = engine.getGameView(store, created.id, student.id);
  assert.equal(studentView.puzzleProgress.slots[0].pieceId, "planting:agent");
  assert.equal(studentView.puzzleProgressByUser, undefined);
});

test("stage 10 node moves: students execute single-edge moves on their turn", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacherId = game.teacherId;

  engine.setGamePhase(store, game.id, teacherId, "initial_proposals");
  const firstId = game.players[0];
  const secondId = game.players[1];
  const ownedNode = game.nodes.find((node) => node.ownerIds?.includes(firstId));
  const freshTarget = game.nodes.find((node) => (
    node.id !== ownedNode.id
    && !game.sharedEdges.some((edge) => edge.source === ownedNode.id && edge.target === node.id)
  ));
  engine.submitProposal(store, game.id, firstId, {
    change: { action: "add", source: ownedNode.id, target: freshTarget.id, label: "relates to" },
  });

  engine.setGamePhase(store, game.id, teacherId, "collaborative_construction");
  assert.equal(game.turn.order[game.turn.index], firstId);

  // A proposal-origin move must match an edge from the mover's own proposals.
  assert.throws(
    () => engine.executeNodeMove(store, game.id, firstId, {
      source: ownedNode.id, target: freshTarget.id, label: "wrong label", origin: "proposal",
    }),
    /not part of one of your proposals/,
  );

  const afterFirst = engine.executeNodeMove(store, game.id, firstId, {
    source: ownedNode.id, target: freshTarget.id, label: "relates to", origin: "proposal",
  });
  assert.ok(afterFirst.sharedEdges.some((edge) => (
    edge.source === ownedNode.id && edge.target === freshTarget.id && edge.label === "relates to"
  )));
  assert.equal(game.turn.order[game.turn.index], secondId);

  // Board-origin moves allow any valid edge between known nodes.
  let boardPair = null;
  outer: for (const a of game.nodes) {
    for (const b of game.nodes) {
      if (a.id === b.id) continue;
      if (game.sharedEdges.some((edge) => edge.source === a.id && edge.target === b.id)) continue;
      boardPair = [a.id, b.id];
      break outer;
    }
  }
  const afterSecond = engine.executeNodeMove(store, game.id, secondId, {
    source: boardPair[0], target: boardPair[1], label: "supports", origin: "board",
  });
  assert.ok(afterSecond.sharedEdges.some((edge) => (
    edge.source === boardPair[0] && edge.target === boardPair[1] && edge.label === "supports"
  )));

  // Out of turn is rejected.
  assert.throws(
    () => engine.executeNodeMove(store, game.id, secondId, {
      source: boardPair[0], target: boardPair[1], label: "again", origin: "board",
    }),
    /not your turn/i,
  );
});

test("stage 10 collaborative puzzle board: shared progress follows turn-based board moves", () => {
  const store = engine.createEmptyStore();
  const teacher = engine.registerUser(store, { username: "collabteacher", password: "teacher123", role: "teacher" });
  const first = engine.registerUser(store, { username: "collabfirst", password: "student123", role: "student" });
  const second = engine.registerUser(store, { username: "collabsecond", password: "student123", role: "student" });
  const created = engine.createGame(store, teacher.id, { title: "Collaborative board game" });
  const zip = makeStoredZip({
    "story.txt": "A gardener plants seeds in the school garden.",
    "events.json": JSON.stringify({
      events: [
        {
          id: "planting",
          trigger: "plants",
          agent: ["gardener"],
          patient: ["seeds"],
          location: "school garden",
          time: "spring",
        },
      ],
    }),
  });

  engine.joinGame(store, first.id, created.joinCode);
  engine.joinGame(store, second.id, created.joinCode);
  engine.importGameData(store, created.id, teacher.id, gameDataFromZip(zip, { title: "Collaborative board game" }));
  const game = engine.requireGame(store, created.id);
  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.COLLABORATIVE);
  assert.equal(game.turn.order[game.turn.index], first.id);

  assert.throws(
    () => engine.saveCollaborativePuzzleProgress(store, game.id, second.id, {
      progress: { placedEvents: [{ eventId: "planting", left: "32px", top: "48px" }] },
    }),
    /not your turn/i,
  );

  const layout = engine.saveCollaborativePuzzleProgress(store, game.id, first.id, {
    progress: {
      placedEvents: [{ eventId: "planting", left: "32px", top: "48px" }],
      slots: [{ slotId: "planting:agent", pieceId: "planting:agent" }],
      loosePieces: [{ pieceId: "planting:patient", left: "120px", top: "200px" }],
    },
  });
  assert.equal(layout.slots.length,0);
  const revision=game.constructionRevision;
  const submit = puzzleProgress=>engine.submitConstructionTurn(store,game.id,first.id,{
    constructionRevision:revision,puzzleProgress,
    boardEdges:[{edge:{source:"planting:action",target:"planting:agent",label:"does"}}],
  });
  const loosePieces=["planting:agent","planting:patient"].map((pieceId,i)=>({pieceId,left:i*500+"px",top:"100px"}));
  assert.throws(()=>submit({loosePieces}),/one connection/);
  assert.throws(()=>submit({loosePieces,pendingLinks:[{a:"planting:agent",b:"planting:patient"}]}),/one connection/);
  assert.throws(()=>submit({loosePieces,slots:[{slotId:"planting:agent",pieceId:"planting:agent"}]}),/one connection/);
  assert.throws(()=>engine.executeNodeMove(store,game.id,first.id,{
    source:"planting:action",target:"planting:agent",label:"does",origin:"board",
  }),/two nodes/);
  assert.equal(game.turn.order[game.turn.index],first.id);
  assert.equal(game.constructionRevision,revision);
  assert.equal(game.sharedEdges.length,0);
});

test("story pairs require exactly one completed relationship and preserve accepted connections", () => {
  const store = engine.createEmptyStore();
  const teacher = engine.registerUser(store, {username:"pairteacher",password:"teacher123",role:"teacher"});
  const [a,b] = ["pairfirst","pairsecond"].map(username => engine.registerUser(store,{username,password:"student123",role:"student"}));
  const game = engine.createGame(store,teacher.id,{title:"Pair test"});
  for (const player of [a,b]) engine.joinGame(store,player.id,game.joinCode);
  const zip = makeStoredZip({"story.txt":"A gardener plants seeds.", "events.json":JSON.stringify({events:[
    {id:"planting",trigger:"plants",agent:["gardener"],patient:["seeds"]},
  ]})});
  engine.importGameData(store,game.id,teacher.id,gameDataFromZip(zip,{title:"Pair test"}));
  engine.setGamePhase(store,game.id,teacher.id,engine.PHASES.INITIAL);
  const x = "planting:agent", y = "planting:patient";
  const loosePieces = [x,y].map((pieceId,i) => ({pieceId,left:i*500+"px",top:"50px"}));
  const pending = {loosePieces,pendingLinks:[{a:x,b:y},{a:y,b:x},{a:x,b:x},{a:x,b:"unknown"}]};
  engine.savePuzzleProgress(store,game.id,a.id,pending);
  assert.deepEqual(engine.getPuzzleProgress(store,game.id,a.id).pendingLinks,[{a:x,b:y}]);
  engine.setGamePhase(store,game.id,teacher.id,engine.PHASES.COLLABORATIVE);
  const puzzleProgress = {loosePieces,pendingLinks:[],placedEvents:[{eventId:"planting"}],
    slots:[x,y].map(pieceId => ({slotId:pieceId,pieceId,mode:"connected"}))};
  const constructionRevision=engine.requireGame(store,game.id).constructionRevision;
  const extra = ["planting:location","planting:time"].map((pieceId,i) => ({pieceId,slotId:"other:"+i,mode:"connected"}));
  assert.throws(() => engine.submitConstructionTurn(store,game.id,a.id,{
    constructionRevision,puzzleProgress:{...puzzleProgress,slots:[...puzzleProgress.slots,...extra]},
  }), /one connection per turn/);
  const body={puzzleProgress,constructionRevision,requestId:"first"};
  const sent=engine.submitConstructionTurn(store,game.id,a.id,body);
  assert.equal(engine.submitConstructionTurn(store,game.id,a.id,body).constructionRevision,sent.constructionRevision);
  assert.throws(()=>engine.submitConstructionTurn(store,game.id,a.id,{puzzleProgress,constructionRevision:sent.constructionRevision}),/not your turn/);
  const other = engine.getGameView(store,game.id,b.id);
  assert.equal(other.collaborativePuzzleProgress.slots.length,2);
  assert.deepEqual(other.sharedEdges.map(edge => edge.target).sort(),[x,y]);
  for (const draft of [puzzleProgress,{loosePieces,pendingLinks:[],slots:[],placedEvents:[]}]) {
    assert.throws(()=>engine.submitConstructionTurn(store,game.id,b.id,{
      constructionRevision:other.constructionRevision,puzzleProgress:draft}),/one connection/);
  }
  assert.equal(engine.getGameView(store,game.id,a.id).sharedEdges.length,2);
  const removal={removeEventId:"planting",requestId:"delete",constructionRevision:other.constructionRevision,
    puzzleProgress:{loosePieces,slots:[],placedEvents:[],pendingLinks:[]}};
  const remove=(player,patch={})=>engine.submitConstructionTurn(store,game.id,player.id,{...removal,...patch});
  assert.throws(()=>remove(a),/not your turn/);
  assert.throws(()=>remove(teacher),/Only students/);
  assert.throws(()=>remove(b,{removeEventId:"unknown"}),/one connection/);
  assert.throws(()=>remove(b,{puzzleProgress:{...removal.puzzleProgress,placedEvents:[{eventId:"planting"}]}}),/one connection/);
  assert.throws(()=>remove(b,{puzzleProgress:{...removal.puzzleProgress,pendingLinks:[{a:x,b:y}]}}),/one connection/);
  const deleted=remove(b);
  assert.equal(deleted.currentTurnUserId,a.id);
  assert.deepEqual(deleted.sharedEdges,[]);
  assert.deepEqual(deleted.collaborativePuzzleProgress.loosePieces,loosePieces);
  assert.equal(remove(b).constructionRevision,deleted.constructionRevision);
  assert.equal(engine.getGameView(store,game.id,teacher.id).currentTurnUserId,a.id);

});

test("stage 10 construction reset: teacher restores collaborative graph to initial state", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const firstId = game.players[0];
  const secondId = game.players[1];

  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.INITIAL);
  const ownedNode = game.nodes.find((node) => node.ownerIds?.includes(firstId));
  const freshTarget = game.nodes.find((node) => (
    node.id !== ownedNode.id
    && !game.sharedEdges.some((edge) => edge.source === ownedNode.id && edge.target === node.id)
  ));
  const proposal = engine.submitProposal(store, game.id, firstId, {
    change: { action: "add", source: ownedNode.id, target: freshTarget.id, label: "relates to" },
  });

  assert.throws(
    () => engine.resetCollaborativeConstruction(store, game.id, teacher.id),
    /Collaborative Construction/,
  );

  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.COLLABORATIVE);
  const afterExecute = engine.executeProposal(store, game.id, firstId, proposal.id);
  assert.equal(afterExecute.sharedEdges.length, game.startingEdges.length + 1);
  assert.equal(afterExecute.currentTurnUserId, secondId);
  assert.equal(game.proposals[0].status, "executed");
  assert.equal(game.participation[firstId].proposalsExecuted, 1);

  assert.throws(
    () => engine.resetCollaborativeConstruction(store, game.id, firstId),
    /Only this game's teacher/,
  );

  const reset = engine.resetCollaborativeConstruction(store, game.id, teacher.id);
  assert.deepEqual(reset.sharedEdges, game.startingEdges);
  assert.equal(reset.currentTurnUserId, firstId);
  assert.equal(game.proposals[0].status, "submitted");
  assert.equal(game.proposals[0].executedAt, undefined);
  assert.equal(game.participation[firstId].proposalsExecuted, 0);
  assert.deepEqual(game.scoring, { phase2: null, final: null });
  assert.deepEqual(game.corrections, []);
  assert.equal(game.finalResults, null);
});

test("stage 10 collaborative construction undo: only the current player can undo the latest move", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const firstId = game.players[0];
  const secondId = game.players[1];
  const thirdId = game.players[2];

  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.COLLABORATIVE);

  const firstPair = game.nodes.slice(0, 2).map((node) => node.id);
  const afterFirst = engine.executeNodeMove(store, game.id, firstId, {
    source: firstPair[0],
    target: firstPair[1],
    label: "supports",
    origin: "board",
  });
  assert.equal(afterFirst.currentTurnUserId, secondId);

  const secondPair = game.nodes.slice(2, 4).map((node) => node.id);
  const afterSecond = engine.executeNodeMove(store, game.id, secondId, {
    source: secondPair[0],
    target: secondPair[1],
    label: "supports",
    origin: "board",
  });
  assert.equal(afterSecond.currentTurnUserId, thirdId);
  assert.equal(afterSecond.collaborativeConstructionUndoAvailable, true);

  assert.throws(()=>engine.undoCollaborativeConstruction(store,game.id,firstId),/not your turn/);
  const undone = engine.undoCollaborativeConstruction(store, game.id, thirdId);
  assert.deepEqual(undone.sharedEdges, afterFirst.sharedEdges);
  assert.equal(undone.currentTurnUserId, secondId);
  assert.equal(undone.collaborativeConstructionUndoAvailable, true);
});

test("stage 8 badges: every student gets a strength profile and threshold badges judge quality", () => {
  const store = seededStore();
  const game = sampleGame(store);
  const teacher = userByName(store, "teacher");
  const maya = userByName(store, "maya");
  const liam = userByName(store, "liam");
  const noah = userByName(store, "noah");

  engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.SCORING);
  ["The spill edge is backwards.", "The story says the spill pollutes the river.", "So we should change the label."]
    .forEach((message) => engine.addChatMessage(store, game.id, noah.id, { message }));
  legacyCorrectionSession(game);
  const view = engine.submitCorrection(store, game.id, maya.id, { choiceId: "cc-spill-label", optionId: "pollutes", hintUsed: true });
  const correction = view.corrections.find((item) => item.choiceId === "cc-spill-label");
  engine.approveCorrection(store, game.id, liam.id, correction.id);
  engine.approveCorrection(store, game.id, noah.id, correction.id);

  const { finalResults } = engine.setGamePhase(store, game.id, teacher.id, engine.PHASES.FINAL);
  const entry = (user) => finalResults.individualParticipation.find((item) => item.user.id === user.id);
  const keys = (user) => entry(user).badges.map((badge) => badge.key);

  assert.deepEqual(Object.keys(finalResults.badges), ["sharpReader", "evidenceDetective", "masterBuilder", "fixer", "independentThinker", "teamPlayer", "discussionLeader"]);
  // A correct correction earns Fixer, but using a hint rules out Independent Thinker.
  assert.ok(keys(maya).includes("fixer"));
  assert.ok(!keys(maya).includes("independentThinker"));
  assert.match(entry(maya).badges.find((badge) => badge.key === "fixer").detail, /1 of your 1 corrections/);
  // Three discussion messages earn Discussion Leader; message count alone earns nothing else.
  assert.ok(keys(noah).includes("discussionLeader"));
  assert.deepEqual(finalResults.badges.discussionLeader.winners.map((user) => user.id), [noah.id]);
  // Everyone gets a profile with a strength or a tip, even without badges.
  for (const user of [maya, liam, noah]) {
    const { profile } = entry(user);
    assert.ok(profile.strength || profile.tip, `${user.username} has a profile`);
    assert.ok(Object.values(profile.areas).every((value) => value >= 0 && value <= 1));
  }
  assert.equal(entry(maya).profile.areas.fixing, 1);
  assert.equal(entry(maya).profile.areas.independence, 0);
});

test("stage 8 badges: construction moves and proposals are scored against the answer key", () => {
  const { createBadgeAwards } = require("../backend/domain/badges");
  const { computeBadges } = createBadgeAwards();
  const gold = new Set(["a>b", "b>c"]);
  const key = (edge) => `${edge.source}>${edge.target}`;
  const helpers = {
    hasAnswerKey: true, evidenceEnabled: true,
    requiresEvidence: () => true,
    isCorrectEdge: (edge) => gold.has(key(edge)),
    proposalEdges: (proposal) => proposal.edges,
    scoreEdges: (edges) => { const correct = edges.filter((edge) => gold.has(key(edge))).length; const p = correct / (edges.length || 1), r = correct / gold.size; return { f1: p + r ? (2 * p * r) / (p + r) : 0 }; },
    slotEdge: (slot) => slot.edge,
  };
  const evidence = (ids) => ({ version: 1, connections: Object.fromEntries(ids.map((id) => [id, [{ start: 0, end: 4 }]])) });
  const game = {
    players: ["good", "sloppy"],
    participation: { good: { proposalsSubmitted: 1 }, sloppy: { proposalsSubmitted: 1 } },
    proposals: [
      { playerId: "good", createdAt: "1", edges: [{ source: "a", target: "b" }, { source: "b", target: "c" }],
        metadata: { puzzleProgress: { slots: [{ connectionId: "s1", edge: { source: "a", target: "b" } }, { connectionId: "s2", edge: { source: "b", target: "c" } }], evidence: evidence(["s1", "s2"]) } } },
      { playerId: "sloppy", createdAt: "1", edges: [{ source: "c", target: "a" }],
        metadata: { puzzleProgress: { slots: [{ connectionId: "s1", edge: { source: "c", target: "a" } }] } } },
    ],
    constructionMoveLog: [
      { actorId: "good", changes: [{ type: "edge_added", source: "a", target: "b" }] },
      { actorId: "sloppy", changes: [{ type: "edge_added", source: "c", target: "a" }] },
      { actorId: "sloppy", undone: true, changes: [{ type: "edge_added", source: "b", target: "c" }] },
    ],
    corrections: [], chat: [],
  };
  const { perPlayer } = computeBadges(game, helpers);
  assert.deepEqual(perPlayer.good.badges.map((badge) => badge.key), ["sharpReader", "evidenceDetective", "masterBuilder"]);
  assert.deepEqual(perPlayer.sloppy.badges, []);
  assert.equal(perPlayer.good.profile.areas.building, 1);
  assert.equal(perPlayer.sloppy.profile.areas.building, 0); // the undone correct move does not count
  assert.ok(perPlayer.sloppy.profile.tip);
});

test("student discussion pairs only scored collaborative endpoints and protects the correction key", () => {
  const store = seededStore(), game = sampleGame(store);
  const [student, observer] = game.players;
  game.puzzleData = { events:[{id:"run",trigger:"runs",scene_index:0,location:"SECRET"},
    {id:"unsubmitted",trigger:"SECRET"}], scenes:[{order:0,title:"SECRET",image_url:"thumb"}] };
  game.nodes = ["run:action","x","y","z","hidden"].map(id => ({id,label:id==="hidden"?"SECRET":id,ownerIds:[student]}));
  game.sharedEdges = ["does","acts on","happens at"].map((label,i)=>({
    id:"submitted"+i,source:"run:action",target:["x","y","z"][i],label,
  }));
  game.goldEdges = [...game.sharedEdges.slice(0,2),{id:"key",source:"run:action",target:"hidden",label:"happens at"},
    {id:"other",source:"unsubmitted:action",target:"hidden",label:"does"}];
  game.collaborativePuzzleProgress = {slots:[],placedEvents:[],loosePieces:[{pieceId:"x",left:"32px",top:"90px"}]};
  const before = structuredClone(game.sharedEdges);
  const teacher = engine.setGamePhase(store,game.id,game.teacherId,engine.PHASES.SCORING);
  const view = engine.getGameView(store,game.id,student);
  const score = view.scoring.phase2;
  assert.deepEqual(score.connections.map(c => c.correct),[true,false]);
  assert.equal(score.connections[0].a,score.connections[1].a);
  assert.equal(view.nodes.length,3);
  assert.equal(view.nodes[0].left,"32px");
  assert.equal(view.puzzleData.scenes[0].image_url,"thumb");
  for (const field of ["precision","recall","f1","correctEdgeCount"]) assert.equal(score[field],teacher.scoring.phase2[field]);
  assert.equal(score.recall,0.5);
  assert.equal(score.precision,2/3);
  assert.doesNotMatch(JSON.stringify(view),/SECRET|unsubmitted|missingEdge|goldEdgeId|expected|edgeAnalyses/);
  assert.deepEqual(view.goldEdges,[]);
  assert.deepEqual(view.correctionChoices,[]);
  assert.deepEqual(game.sharedEdges,before);
  assert.equal(teacher.scoring.phase2.missingEdges.length,2);
  engine.updateDiscussionFocus(store,game.id,game.teacherId,{focusEventId:"unsubmitted",leaderUserId:observer});
  assert.equal(engine.getGameView(store,game.id,student).discussion.focusEventId,"");
  assert.throws(()=>engine.updateDiscussionFocus(store,game.id,observer,{focusEventId:"unsubmitted"}),/Unknown/);
  engine.updateDiscussionFocus(store,game.id,observer,{focusEventId:"run"});
  assert.equal(engine.getGameView(store,game.id,student).discussion.focusEventId,"run");
  engine.setGamePhase(store,game.id,game.teacherId,engine.PHASES.CORRECTIONS);
  const correctionView = engine.getGameView(store,game.id,student);
  assert.deepEqual(correctionView.scoring.phase2,score);
  assert.doesNotMatch(JSON.stringify(correctionView),/SECRET|unsubmitted|missingEdge|goldEdgeId|expected|edgeAnalyses|analysisIndexes/);
  const teacherReview = engine.getGameView(store,game.id,game.teacherId);
  assert.deepEqual(teacherReview.scoring.phase2,teacher.scoring.phase2);
  assert.deepEqual(teacherReview.collaborativeReview,teacher.collaborativeReview);
});

test("empty collaborative discussion reveals no solution nodes or default missing focus", () => {
  const store = seededStore(), game = sampleGame(store);
  game.sharedEdges = [];
  engine.setGamePhase(store,game.id,game.teacherId,engine.PHASES.SCORING);
  const view = engine.getGameView(store,game.id,game.players[0]);
  assert.deepEqual(view.nodes,[]);
  assert.deepEqual(view.scoring.phase2.connections,[]);
  assert.equal(view.discussion.focusEventId,"");
  assert.equal(view.scoring.phase2.f1,0);
});

test("teacher and students review the same pairs and retain exact focus through leader changes", () => {
  const store = seededStore(), game = sampleGame(store);
  const [leader, observer] = game.players;
  game.puzzleData = {events:[{id:"e",trigger:"sees"}],scenes:[]};
  game.nodes = ["e:action","x","y","z","answer"].map(id=>({id,label:id,ownerIds:[leader,observer]}));
  game.sharedEdges = ["does","acts on","happens at"].map((label,i)=>({
    id:"s"+i,source:"e:action",target:["x","y","z"][i],label
  }));
  game.goldEdges = [{id:"key",source:"e:action",target:"answer",label:"does"}];
  const teacher = engine.setGamePhase(store,game.id,game.teacherId,engine.PHASES.SCORING);
  const original = structuredClone(game.scoring);
  const studentView = () => engine.getGameView(store,game.id,observer);
  assert.deepEqual(teacher.collaborativeReview.connections,studentView().scoring.phase2.connections);
  assert.equal(teacher.collaborativeReview.connections.length,2);
  assert.equal(teacher.scoring.phase2.missingEdges.length,1);
  assert.equal(studentView().collaborativeReview,undefined);
  assert.doesNotMatch(JSON.stringify(studentView()),/answer|missingEdges|expected|edgeAnalyses/);
  engine.updateDiscussionFocus(store,game.id,game.teacherId,{focusEventId:"e",connectionIndex:1,leaderUserId:leader});
  assert.equal(studentView().discussion.connectionIndex,1);
  assert.throws(()=>engine.updateDiscussionFocus(store,game.id,observer,{focusEventId:"e",connectionIndex:0}),/Only the teacher/);
  assert.throws(()=>engine.updateDiscussionFocus(store,game.id,leader,{focusEventId:"e",connectionIndex:3}),/Unknown/);
  engine.updateDiscussionFocus(store,game.id,game.teacherId,{leaderUserId:observer});
  assert.equal(studentView().discussion.connectionIndex,1);
  assert.equal(studentView().discussion.leaderUserId,observer);
  engine.updateDiscussionFocus(store,game.id,observer,{focusEventId:"e",connectionIndex:0});
  assert.equal(engine.getGameView(store,game.id,game.teacherId).discussion.connectionIndex,0);
  const active = engine.getGameView(structuredClone(store),game.id,leader).discussion;
  assert.equal(active.connectionIndex,0);
  assert.throws(()=>engine.updateDiscussionFocus(store,game.id,leader,{focusEventId:""}),/Only the teacher/);
  engine.updateDiscussionFocus(store,game.id,observer,{focusEventId:""});
  assert.equal(studentView().discussion.focusEventId,"");
  assert.equal(studentView().discussion.connectionIndex,undefined);
  assert.equal(studentView().discussion.leaderUserId,observer);
  engine.updateDiscussionFocus(store,game.id,game.teacherId,{leaderUserId:leader});
  assert.equal(studentView().discussion.focusEventId,"");
  engine.updateDiscussionFocus(store,game.id,leader,{focusEventId:"e",connectionIndex:1});
  engine.setGamePhase(store,game.id,game.teacherId,engine.PHASES.SCORING);
  assert.equal(studentView().discussion.focusEventId,"");
  assert.equal(studentView().discussion.connectionIndex,undefined);
  assert.deepEqual(game.scoring,original);
});

test("results retain both assignment grades in endpoint order without sharing the key", () => {
  const store = seededStore(), game = sampleGame(store);
  const grades = [[true,true],[true,false],[false,true],[false,false]];
  game.puzzleData = {events:grades.map((_,i)=>({id:"event"+i,trigger:"uses"})),scenes:[]};
  game.nodes = ["a","b","SECRET"].map(id=>({id,label:id,ownerIds:[]}));
  game.sharedEdges = grades.flatMap((_,i)=>["does","acts on"].map((label,j)=>({
    id:i+"-"+j, source:"event"+i+":action", label, target:j?"b":"a"
  })));
  game.goldEdges = game.sharedEdges.map((e,i)=>({...e,id:"key"+i,target:grades[Math.floor(i/2)][i%2]?e.target:"SECRET"}));
  game.sharedEdges.reverse();
  const teacher = engine.setGamePhase(store,game.id,game.teacherId,engine.PHASES.SCORING);
  const student = engine.getGameView(store,game.id,game.players[0]);
  for (const view of [teacher.collaborativeReview,student.scoring.phase2]) {
    assert.deepEqual(view.connections.map(c=>c.endpoints),grades.slice().reverse());
    assert.deepEqual(view.connections.map(c=>c.correct),[false,false,false,true]);
  }
  assert.deepEqual(teacher.collaborativeReview.analysisIndexes[0],[1,0]);
  assert.doesNotMatch(JSON.stringify(student),/SECRET|analysisIndexes|edgeAnalyses|missingEdges|expected|goldEdgeId/);
  assert.equal(student.scoring.phase2.correctEdgeCount,4);
  assert.equal(student.scoring.phase2.f1,.5);
});

test("correction turns are isolated, revisioned and graded only at phase completion", () => {
  const store = seededStore(), game = sampleGame(store);
  const [a,b,c] = game.players;
  const phase = name => engine.setGamePhase(store,game.id,game.teacherId,name);
  game.argumentModelVersion = 2;
  engine.importGameData(store,game.id,game.teacherId,{events:[
    {id:"read",trigger:"reads",agent:["Ada"],patient:["book"]},
    {id:"use",trigger:"uses",agent:["Ben"],patient:["pen"]},
  ]});
  phase(engine.PHASES.COLLABORATIVE);
  const pieces = game.puzzleData.semanticArguments.map(p=>p.id);
  const loosePieces = pieces.map((pieceId,i)=>({pieceId,left:(100+i*480)+"px",top:"125px"}));
  const slots = (event,i) => ["agent","patient"].map((role,j)=>({
    slotId:event+":"+role,pieceId:pieces[i+j],mode:"connected",
  }));
  engine.submitConstructionTurn(store,game.id,a,{constructionRevision:game.constructionRevision,puzzleProgress:{version:3,loosePieces,slots:slots("use",0),
    placedEvents:[{eventId:"use"}],pendingLinks:[]}});
  phase(engine.PHASES.SCORING);
  const original = structuredClone([game.scoring.phase2,game.sharedEdges,game.collaborativePuzzleProgress]);
  const review = engine.getGameView(store,game.id,a).scoring.phase2;
  const first = phase(engine.PHASES.CORRECTIONS);
  const get = user => engine.getGameView(store,game.id,user);
  const move = (user,body)=>engine.submitConstructionTurn(store,game.id,user,body);
  const start = get(a).correctionBoard;
  assert.deepEqual(start,first.correctionBoard);
  assert.deepEqual(start.progress.loosePieces,loosePieces);
  assert.deepEqual(start.progress.slots,slots("use",0));
  assert.deepEqual(start.progress.pendingLinks,[]);
  assert.doesNotMatch(JSON.stringify(start),/occurrences|correctEdgeCount|expected|goldEdges|missingEdges|analysisIndexes/);
  assert.equal(start.puzzleData.events[0].agent,undefined);
  assert.throws(()=>engine.submitCorrection(store,game.id,a,{}),/board/);
  const body={correctionTurn:true,constructionRevision:first.constructionRevision,requestId:"turn-a",
    puzzleProgress:{...start.progress,slots:slots("read",0),placedEvents:[{eventId:"read"}]}};
  assert.throws(()=>move(b,body),/not your turn/);
  assert.throws(()=>move(game.teacherId,body),/Only students/);
  assert.throws(()=>move(a,{...body,puzzleProgress:{...body.puzzleProgress,
    slots:[...body.puzzleProgress.slots,...slots("use",2)],placedEvents:[{eventId:"use"},{eventId:"read"}]}}),/one connection/);
  const accepted=move(a,body);
  assert.equal(accepted.currentTurnUserId,b);
  assert.equal(move(a,body).constructionRevision,accepted.constructionRevision);
  assert.throws(()=>move(b,{...body,requestId:"stale"}),/changed/);
  const restored = JSON.parse(JSON.stringify(store));
  assert.deepEqual(engine.getGameView(restored,game.id,b).correctionBoard,accepted.correctionBoard);
  const next = move(b,{correctionTurn:true,constructionRevision:accepted.constructionRevision,
    puzzleProgress:{loosePieces,slots:[...slots("read",0),...slots("use",2)],
      placedEvents:[{eventId:"read"},{eventId:"use"}],pendingLinks:[]}});
  const removal = {correctionTurn:true, constructionRevision:next.constructionRevision, removeEventId:"read"};
  assert.throws(()=>move(c,{...removal,puzzleProgress:{
    slots:[],loosePieces:[],placedEvents:[],pendingLinks:[],
  }}),/one connection/);
  const remaining = {slots:slots("use",2),loosePieces,placedEvents:[{eventId:"use"}],pendingLinks:[]};
  assert.throws(()=>move(c,{...removal,removeEventId:undefined,puzzleProgress:remaining}),/one connection/);
  assert.throws(()=>move(c,{...removal,puzzleProgress:{
    ...remaining,pendingLinks:[{a:pieces[0],b:pieces[1]}],
  }}),/one connection/);
  assert.equal(get(c).currentTurnUserId,c);
  assert.equal(get(c).constructionRevision,next.constructionRevision);
  assert.equal(next.currentTurnUserId,c);
  assert.deepEqual(get(c).scoring.phase2,review);
  assert.deepEqual(get(game.teacherId).correctionBoard,next.correctionBoard);
  assert.deepEqual([game.scoring.phase2,game.sharedEdges,game.collaborativePuzzleProgress],original);
  assert.equal(game.scoring.final,null);
  const final = phase(engine.PHASES.FINAL);
  assert.equal(final.finalResults.finalGraphAccuracy.f1,1);
  assert.deepEqual(final.scoring.phase2,original[0]);
  assert.deepEqual(game.sharedEdges,original[1]);
  assert.throws(()=>move(c,body),/closed/);
  assert.deepEqual(phase(engine.PHASES.CORRECTIONS).correctionBoard,next.correctionBoard);
});

test("generic corrections accept student-authored events without revealing solution labels",()=>{
  const store=seededStore(), game=sampleGame(store);
  const original=structuredClone(game.sharedEdges);
  const start=engine.setGamePhase(store,game.id,game.teacherId,engine.PHASES.CORRECTIONS);
  const {progress,puzzleData}=start.correctionBoard;
  assert.ok(!puzzleData.events.some(e=>e.trigger==="pollutes"));
  const id=puzzleData.events.find(e=>e.trigger==="protects").id;
  for(const s of progress.slots) s.slotId=s.slotId.replace(id+":","custom-abc:");
  progress.placedEvents.find(e=>e.eventId===id).eventId="custom-abc";
  engine.submitConstructionTurn(store,game.id,start.currentTurnUserId,{correctionTurn:true,
    constructionRevision:start.constructionRevision,puzzleProgress:progress,
    customEvents:[{id:"custom-abc",trigger:"pollutes"}]});
  const final=engine.setGamePhase(store,game.id,game.teacherId,engine.PHASES.FINAL);
  assert.ok(final.sharedEdges.some(e=>e.label==="pollutes"));
  assert.deepEqual(game.sharedEdges,original);
});

test("final review matches undirected pairs and distinguishes events with the same label", () => {
  const store = seededStore(), game = sampleGame(store);
  const [student] = game.players;
  engine.importGameData(store,game.id,game.teacherId,{events:[
    {id:"first",trigger:"uses",agent:["Ada"],patient:["pen"]},
    {id:"second",trigger:"uses",agent:["Ben"],patient:["paper"]},
    {id:"legacy",trigger:"needs"},
  ]});
  const assignment = (event,role,target) => ({
    id:event+":"+role+":"+target, source:event+":action", target,
    label:({agent:"does",patient:"acts on",time:"happens when",location:"happens at"})[role],
  });
  game.goldEdges.push(assignment("first","patient","second:patient"),
    assignment("legacy","agent","A"),assignment("legacy","location","B"),
    assignment("legacy","time","C"));
  game.sharedEdges = [
    assignment("first","patient","first:agent"), assignment("first","agent","second:patient"),
    assignment("second","agent","first:agent"), assignment("second","patient","first:patient"),
  ];
  engine.setGamePhase(store,game.id,game.teacherId,engine.PHASES.SCORING);
  const start = structuredClone([game.scoring.phase2,game.sharedEdges]);
  const teacher = engine.setGamePhase(store,game.id,game.teacherId,engine.PHASES.FINAL);
  const studentView = engine.getGameView(store,game.id,student);
  assert.deepEqual(studentView.finalReview,teacher.finalReview);
  assert.deepEqual([game.scoring.phase2,game.sharedEdges],start);
  const {connections,nodes,ambiguous} = studentView.finalReview;
  assert.deepEqual(connections.map(({eventId,correct,missing})=>[eventId,correct,missing]),[
    ["first",true,false],["second",false,false],["second",false,true],
  ]);
  assert.equal(ambiguous,1);
  assert.equal(connections[0].a,connections[1].a);
  assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length);
  assert.notEqual(connections[1].id,connections[2].id);
});
