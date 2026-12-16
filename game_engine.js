"use strict";

const crypto = require("node:crypto");
const semanticArguments = require("./backend/domain/semantic-arguments");
const connectionEvidence = require("./backend/domain/connection-evidence");
const constructionHistory = require("./backend/domain/construction-history");
const { createGraphScoring } = require("./backend/domain/scoring");
const { scoreGraph } = createGraphScoring({ deepClone });
const { createBadgeAwards } = require("./backend/domain/badges");
const { computeBadges } = createBadgeAwards();

const PHASES = Object.freeze({
  SETUP: "setup",
  INITIAL: "initial_proposals",
  COLLABORATIVE: "collaborative_construction",
  SCORING: "scoring_discussion",
  CORRECTIONS: "corrections",
  FINAL: "final_results",
});

const VALID_PHASES = new Set(Object.values(PHASES));
const VALID_ROLES = new Set(["teacher", "student"]);
const PASSWORD_ITERATIONS = 120000;
const PASSWORD_KEY_LENGTH = 32;
const PASSWORD_DIGEST = "sha256";
const AUTH_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function nowIso() {
  return new Date().toISOString();
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createEmptyStore() {
  return {
    schemaVersion: 1,
    metadata: {},
    nextIds: {
      user: 1,
      session: 1,
      game: 1,
      text: 1,
      node: 1,
      edge: 1,
      proposal: 1,
      chat: 1,
      correction: 1,
      correctionChoice: 1,
    },
    users: [],
    sessions: [],
    games: [],
  };
}

function ensureStoreShape(store) {
  if (!store.metadata) store.metadata = {};
  if (!store.nextIds) store.nextIds = {};
  for (const [key, value] of Object.entries(createEmptyStore().nextIds)) {
    if (!Number.isInteger(store.nextIds[key])) store.nextIds[key] = value;
  }
  if (!Array.isArray(store.users)) store.users = [];
  if (!Array.isArray(store.sessions)) store.sessions = [];
  if (!Array.isArray(store.games)) store.games = [];
  return store;
}

function createId(store, key, prefix) {
  ensureStoreShape(store);
  const id = `${prefix}${store.nextIds[key]}`;
  store.nextIds[key] += 1;
  return id;
}

function randomToken(byteCount = 24) {
  return crypto.randomBytes(byteCount).toString("base64url");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function normalizeUsername(username) {
  return String(username || "").trim().toLowerCase();
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    role: user.role,
  };
}

function requireUser(store, userId) {
  const user = store.users.find((candidate) => candidate.id === userId);
  if (!user) fail(404, "User not found.");
  return user;
}

function findUserByUsername(store, username) {
  const normalized = normalizeUsername(username);
  return store.users.find((user) => user.username === normalized) || null;
}

function passwordRecord(password) {
  const salt = randomToken(16);
  const passwordHash = crypto.pbkdf2Sync(
    String(password),
    salt,
    PASSWORD_ITERATIONS,
    PASSWORD_KEY_LENGTH,
    PASSWORD_DIGEST,
  ).toString("hex");

  return {
    passwordSalt: salt,
    passwordHash,
    passwordIterations: PASSWORD_ITERATIONS,
    passwordDigest: PASSWORD_DIGEST,
  };
}

function verifyPassword(user, password) {
  const hash = crypto.pbkdf2Sync(
    String(password),
    user.passwordSalt,
    user.passwordIterations || PASSWORD_ITERATIONS,
    PASSWORD_KEY_LENGTH,
    user.passwordDigest || PASSWORD_DIGEST,
  ).toString("hex");

  const stored = Buffer.from(user.passwordHash, "hex");
  const computed = Buffer.from(hash, "hex");
  return stored.length === computed.length && crypto.timingSafeEqual(stored, computed);
}

function registerUser(store, input) {
  ensureStoreShape(store);
  const username = normalizeUsername(input?.username);
  const password = String(input?.password || "");
  const role = String(input?.role || "");

  if (!/^[a-z0-9_.@-]{3,64}$/.test(username)) {
    fail(400, "Username must be 3-64 characters using letters, numbers, underscore, dash, dot, or @.");
  }
  if (password.length < 6) fail(400, "Password must be at least 6 characters.");
  if (!VALID_ROLES.has(role)) fail(400, "Role must be teacher or student.");
  if (findUserByUsername(store, username)) fail(409, "Username is already registered.");

  const user = {
    id: createId(store, "user", "u"),
    username,
    role,
    createdAt: nowIso(),
    ...passwordRecord(password),
  };
  store.users.push(user);
  return publicUser(user);
}

function resetUserPassword(store, input) {
  ensureStoreShape(store);
  const username = normalizeUsername(input?.username);
  const password = String(input?.password || "");
  if (!/^[a-z0-9_.@-]{3,64}$/.test(username)) {
    fail(400, "Username must be 3-64 characters using letters, numbers, underscore, dash, dot, or @.");
  }
  if (password.length < 6) fail(400, "Password must be at least 6 characters.");
  const user = findUserByUsername(store, username);
  if (!user) fail(404, "User not found.");
  Object.assign(user, passwordRecord(password));
  return publicUser(user);
}

function createAuthSession(store, userId) {
  requireUser(store, userId);
  const token = randomToken(32);
  const session = {
    id: createId(store, "session", "s"),
    userId,
    tokenHash: hashToken(token),
    createdAt: nowIso(),
    lastSeenAt: nowIso(),
    expiresAt: new Date(Date.now() + AUTH_SESSION_TTL_MS).toISOString(),
  };
  store.sessions.push(session);
  return { token, session };
}

function loginUser(store, input) {
  const username = normalizeUsername(input?.username);
  const user = findUserByUsername(store, username);
  if (!user || !verifyPassword(user, input?.password || "")) {
    fail(401, "Invalid username or password.");
  }
  const { token } = createAuthSession(store, user.id);
  return { user: publicUser(user), token };
}

function userForToken(store, token) {
  ensureStoreShape(store);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const session = store.sessions.find((candidate) => candidate.tokenHash === tokenHash);
  if (!session) return null;
  if (session.expiresAt && Date.parse(session.expiresAt) <= Date.now()) {
    store.sessions = store.sessions.filter((candidate) => candidate !== session);
    return null;
  }
  session.lastSeenAt = nowIso();
  const user = store.users.find((candidate) => candidate.id === session.userId);
  return user || null;
}

function logoutToken(store, token) {
  const tokenHash = hashToken(token || "");
  const before = store.sessions.length;
  store.sessions = store.sessions.filter((session) => session.tokenHash !== tokenHash);
  return before !== store.sessions.length;
}

function generateJoinCode(store) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 100; attempt += 1) {
    let code = "";
    for (let index = 0; index < 6; index += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    if (!store.games.some((game) => game.joinCode === code)) return code;
  }
  fail(500, "Could not generate a unique join code.");
}

function emptyParticipation() {
  return {
    proposalsSubmitted: 0,
    proposalsExecuted: 0,
    chatsSent: 0,
    correctionsSubmitted: 0,
    correctionsApplied: 0,
    approvalsGiven: 0,
    hintsUsed: 0,
    discussionsLed: 0,
  };
}

// Count each time a student is handed the discussion lead (badges reward leading).
function noteDiscussionLeader(game, previousLeader, nextLeader) {
  if (!nextLeader || nextLeader === previousLeader || !game.players.includes(nextLeader)) return;
  const participation = ensureParticipation(game, nextLeader);
  participation.discussionsLed = (participation.discussionsLed || 0) + 1;
}

function emptyDiscussion() {
  return {
    focusEventId: "",
    leaderUserId: "",
    updatedBy: "",
    updatedAt: "",
  };
}

function createGame(store, teacherId, input = {}) {
  const teacher = requireUser(store, teacherId);
  if (teacher.role !== "teacher") fail(403, "Only teachers can create games.");

  const game = {
    id: createId(store, "game", "g"),
    title: String(input.title || "MOSAIC GAME").trim() || "MOSAIC GAME",
    joinCode: generateJoinCode(store),
    // Older API clients retain their occurrence contract; React explicitly opts in.
    argumentModelVersion: input.argumentModelVersion === 2 ? 2 : 1,
    ...(input.argumentModelVersion === 2 ? { evidenceModelVersion: 1 } : {}),
    teacherId,
    phase: PHASES.SETUP,
    createdAt: nowIso(),
    players: [],
    sourceTexts: [],
    nodes: [],
    startingEdges: [],
    goldEdges: [],
    sharedEdges: [],
    proposals: [],
    chat: [],
    correctionChoices: [],
    corrections: [],
    turn: {
      phase: null,
      order: [],
      index: 0,
      updatedAt: nowIso(),
    },
    scoring: {
      phase2: null,
      final: null,
    },
    discussion: emptyDiscussion(),
    puzzleData: null,
    puzzleProgress: {},
    collaborativePuzzleProgress: null,
    collaborativeConstructionHistory: [],
    finalResults: null,
    participation: {},
  };
  store.games.push(game);
  return deepClone(game);
}

function requireGame(store, gameId) {
  const game = store.games.find((candidate) => candidate.id === gameId);
  if (!game) fail(404, "Game not found.");
  constructionHistory.ensureHistory(game);
  if (!game.participation) game.participation = {};
  if (!game.puzzleProgress || typeof game.puzzleProgress !== "object") game.puzzleProgress = {};
  if (!("collaborativePuzzleProgress" in game)) game.collaborativePuzzleProgress = null;
  if (!Array.isArray(game.collaborativeConstructionHistory)) game.collaborativeConstructionHistory = [];
  if (!Number.isInteger(game.constructionRevision) || game.constructionRevision < 0) {
    game.constructionRevision = 0;
  }
  if (!Array.isArray(game.players)) game.players = [];
  if (!Array.isArray(game.sourceTexts)) game.sourceTexts = [];
  if (!Array.isArray(game.nodes)) game.nodes = [];
  if (!Array.isArray(game.proposals)) game.proposals = [];
  if (!Array.isArray(game.chat)) game.chat = [];
  if (!Array.isArray(game.sharedEdges)) game.sharedEdges = [];
  if (!Array.isArray(game.correctionChoices)) game.correctionChoices = [];
  if (!Array.isArray(game.corrections)) game.corrections = [];
  if (!game.scoring) game.scoring = { phase2: null, final: null };
  if (!game.turn) game.turn = { phase: null, order: [], index: 0, updatedAt: nowIso() };
  if (!game.discussion || typeof game.discussion !== "object") game.discussion = emptyDiscussion();
  game.discussion.focusEventId = String(game.discussion.focusEventId || "");
  game.discussion.leaderUserId = game.players.includes(game.discussion.leaderUserId) ? game.discussion.leaderUserId : "";
  game.discussion.updatedBy = String(game.discussion.updatedBy || "");
  game.discussion.updatedAt = String(game.discussion.updatedAt || "");
  collapseSubmittedPuzzleProposals(game);
  return game;
}

function bumpConstructionRevision(game) {
  game.constructionRevision = Number(game.constructionRevision || 0) + 1;
}

function isSubmittedPuzzleProposal(proposal) {
  return proposal?.status === "submitted" && proposal.metadata?.type === "puzzle-board";
}

function collapseSubmittedPuzzleProposals(game) {
  if (!Array.isArray(game.proposals) || game.proposals.length < 2) return false;

  const latestIndexesByPlayer = new Map();
  game.proposals.forEach((proposal, index) => {
    if (isSubmittedPuzzleProposal(proposal)) {
      latestIndexesByPlayer.set(proposal.playerId, index);
    }
  });
  if (!latestIndexesByPlayer.size) return false;

  const nextProposals = game.proposals.filter((proposal, index) => (
    !isSubmittedPuzzleProposal(proposal)
    || latestIndexesByPlayer.get(proposal.playerId) === index
  ));
  const changed = nextProposals.length !== game.proposals.length;
  if (changed) game.proposals = nextProposals;
  return changed;
}

function ensureTeacherForGame(store, game, userId) {
  const user = requireUser(store, userId);
  if (user.role !== "teacher" || game.teacherId !== userId) {
    fail(403, "Only this game's teacher can do that.");
  }
  return user;
}

function ensureGameAccess(store, game, userId) {
  const user = requireUser(store, userId);
  if (game.teacherId === userId || game.players.includes(userId)) return user;
  fail(403, "You are not in this game.");
}

function listGamesForUser(store, userId) {
  const user = requireUser(store, userId);
  return store.games
    .filter((game) => game.teacherId === user.id || game.players.includes(user.id))
    .map((game) => ({
      id: game.id,
      title: game.title,
      joinCode: game.joinCode,
      phase: game.phase,
      teacherId: game.teacherId,
      playerCount: game.players.length,
      completedAt: game.completedAt || null,
    }));
}
function endGame(store, userId, gameId) {
  const user = requireUser(store, userId);
  const game = store.games.find((game) => game.id === gameId);
  if (!game) {
    throw new Error("Game not found.");
  }
  if (game.teacherId !== user.id) {
    throw new Error("Only the teacher can end this game.");
  }
  if (game.phase !== "final_results") {
    throw new Error("The game can only be ended from Final Results.");
  }
  game.completedAt = new Date().toISOString();
  return game;
}

function joinGame(store, userId, joinCode) {
  const user = requireUser(store, userId);
  const normalizedCode = String(joinCode || "").trim().toUpperCase();
  const game = store.games.find((candidate) => candidate.joinCode === normalizedCode);
  if (!game) fail(404, "No game uses that join code.");
  if (user.role !== "student") fail(403, "Only students join games as players.");
  if (!game.players.includes(userId)) game.players.push(userId);
  enrollStudentInSharedImportedContent(game, userId);
  ensureParticipation(game, userId);
  return getGameView(store, game.id, userId);
}

function removePlayer(store, gameId, teacherId, playerId) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  const player = requireUser(store, playerId);
  if (player.role !== "student") fail(400, "Only student players can be removed.");
  if (!game.players.includes(playerId)) fail(404, "That student is not in this game.");

  const previousTurnUserId = currentTurnUserId(game);
  game.players = game.players.filter((userId) => userId !== playerId);
  game.sourceTexts.forEach((text) => {
    text.assignedUserIds = (text.assignedUserIds || []).filter((userId) => userId !== playerId);
  });
  game.nodes.forEach((node) => {
    node.ownerIds = (node.ownerIds || []).filter((userId) => userId !== playerId);
  });
  game.proposals = game.proposals.filter((proposal) => proposal.playerId !== playerId);
  game.chat = game.chat.filter((message) => message.userId !== playerId);
  game.corrections = game.corrections.filter((correction) => correction.requestedBy !== playerId);
  game.corrections.forEach((correction) => {
    correction.requiredApprovals = (correction.requiredApprovals || []).filter((userId) => userId !== playerId);
    correction.approvals = (correction.approvals || []).filter((userId) => userId !== playerId);
  });
  if (game.puzzleProgress) delete game.puzzleProgress[playerId];
  delete game.participation[playerId];

  if (Array.isArray(game.turn?.order)) {
    game.turn.order = game.turn.order.filter((userId) => userId !== playerId);
    if (!game.turn.order.length) {
      game.turn.index = 0;
    } else if (previousTurnUserId && previousTurnUserId !== playerId && game.turn.order.includes(previousTurnUserId)) {
      game.turn.index = game.turn.order.indexOf(previousTurnUserId);
    } else {
      game.turn.index = game.turn.index % game.turn.order.length;
    }
    game.turn.updatedAt = nowIso();
  }

  if (game.finalResults) game.finalResults = null;
  return getGameView(store, gameId, teacherId);
}

function enrollStudentInSharedImportedContent(game, userId) {
  game.sourceTexts.forEach((text) => {
    if (!text.assignToAllStudents) return;
    if (!text.assignedUserIds.includes(userId)) text.assignedUserIds.push(userId);
  });
  game.nodes.forEach((node) => {
    if (!node.ownedByAllStudents) return;
    if (!node.ownerIds.includes(userId)) node.ownerIds.push(userId);
  });
}

function parseUsernameList(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.flatMap((item) => parseUsernameList(item));
  }
  return String(value)
    .split(",")
    .map((item) => normalizeUsername(item))
    .filter(Boolean);
}

function resolveUserIds(store, payload = {}) {
  const ids = Array.isArray(payload.userIds) ? payload.userIds : [];
  const usernames = parseUsernameList(payload.usernames || payload.assignedUsernames || payload.ownerUsernames);
  const resolved = new Set(ids.filter(Boolean));
  usernames.forEach((username) => {
    const user = findUserByUsername(store, username);
    if (!user) fail(400, `Unknown username: ${username}.`);
    resolved.add(user.id);
  });
  return [...resolved];
}

function studentIdsOnly(store, userIds) {
  return [...new Set(userIds)].filter((userId) => requireUser(store, userId).role === "student");
}

function addSourceText(store, gameId, teacherId, input = {}) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  const title = String(input.title || "").trim();
  const body = String(input.body || input.content || "").trim();
  if (!title) fail(400, "Source text title is required.");
  if (!body) fail(400, "Source text body is required.");

  const assignedUserIds = studentIdsOnly(store, resolveUserIds(store, {
    userIds: input.assignedUserIds,
    assignedUsernames: input.assignedUsernames,
  }));

  const text = {
    id: createId(store, "text", "txt-"),
    title,
    body,
    assignedUserIds,
    createdAt: nowIso(),
  };
  game.sourceTexts.push(text);
  return deepClone(text);
}

function addGraphNode(store, gameId, teacherId, input = {}) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  const label = String(input.label || "").trim();
  if (!label) fail(400, "Node label is required.");

  const ownerIds = studentIdsOnly(store, resolveUserIds(store, {
    userIds: input.ownerIds,
    ownerUsernames: input.ownerUsernames,
  }));

  const node = {
    id: input.id ? String(input.id).trim() : createId(store, "node", "n"),
    label,
    type: String(input.type || "concept").trim() || "concept",
    ownerIds,
    createdAt: nowIso(),
  };
  if (!/^[A-Za-z0-9:_-]+$/.test(node.id)) fail(400, "Node id can only contain letters, numbers, colon, underscore, or dash.");
  if (game.nodes.some((candidate) => candidate.id === node.id)) fail(409, "Node id already exists.");
  game.nodes.push(node);
  return deepClone(node);
}

function requireNode(game, nodeId) {
  const node = game.nodes.find((candidate) => candidate.id === nodeId);
  if (!node) fail(400, `Unknown node: ${nodeId}.`);
  return node;
}

function normalizeEdgeInput(game, input = {}, fallbackId = null) {
  const source = String(input.source || "").trim();
  const target = String(input.target || "").trim();
  const label = String(input.label || "").trim();
  if (!source || !target || !label) fail(400, "Edge source, target, and label are required.");
  if (source === target) fail(400, "Edge source and target must be different nodes.");
  requireNode(game, source);
  requireNode(game, target);
  return {
    id: input.id ? String(input.id).trim() : fallbackId,
    source,
    target,
    label,
  };
}

function addStartingEdge(store, gameId, teacherId, input = {}) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  const edge = normalizeEdgeInput(game, input, createId(store, "edge", "e"));
  if (game.startingEdges.some((candidate) => candidate.id === edge.id)) fail(409, "Edge id already exists.");
  game.startingEdges.push(edge);
  if (game.phase === PHASES.SETUP || !game.sharedEdges.length) game.sharedEdges = deepClone(game.startingEdges);
  return deepClone(edge);
}

function addGoldEdge(store, gameId, teacherId, input = {}) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  const edge = normalizeEdgeInput(game, input, createId(store, "edge", "e"));
  if (game.goldEdges.some((candidate) => candidate.id === edge.id)) fail(409, "Edge id already exists.");
  game.goldEdges.push(edge);
  return deepClone(edge);
}

function safeImportedId(value, fallback) {
  const normalized = String(value || fallback)
    .trim()
    .replace(/[^A-Za-z0-9:_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || fallback;
}

function importedRelationLabel(role) {
  return {
    agent: "does",
    patient: "acts on",
    location: "happens at",
    time: "happens when",
  }[role] || "relates to";
}

function importedEventArguments(event) {
  const agent = Array.isArray(event.agent) ? event.agent.filter(Boolean).join(", ") : String(event.agent || "");
  const patient = Array.isArray(event.patient) ? event.patient.filter(Boolean).join(", ") : String(event.patient || "");
  return [
    ["agent", "Agent", agent],
    ["patient", "Patient", patient],
    ["location", "Where", event.location || ""],
    ["time", "When", event.time || ""],
  ]
    .map(([role, type, value]) => ({
      role,
      type,
      value: String(value || "").trim(),
    }))
    .filter((arg) => arg.value && arg.value !== "Not specified");
}

function importGameData(store, gameId, teacherId, input = {}) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  const events = Array.isArray(input.events) ? input.events : [];
  if (!events.length) fail(400, "Imported game data must include at least one event.");

  const studentIds = game.players.slice();
  const title = String(input.title || "Imported story graph").trim() || "Imported story graph";
  const story = String(input.story || "").trim();

  game.title = title;
  game.phase = PHASES.SETUP;
  game.sourceTexts = [];
  game.nodes = [];
  game.startingEdges = [];
  game.goldEdges = [];
  game.sharedEdges = [];
  game.proposals = [];
  game.chat = [];
  game.correctionChoices = [];
  game.corrections = [];
  game.turn = { phase: null, order: [], index: 0, updatedAt: nowIso() };
  game.scoring = { phase2: null, final: null };
  game.discussion = emptyDiscussion();
  game.finalResults = null;
  game.puzzleProgress = {};
  game.collaborativePuzzleProgress = null;
  game.collaborativeConstructionHistory = [];
  constructionHistory.resetHistory(game);
  game.puzzleData = {
    title,
    story,
    events: deepClone(events),
    scenes: deepClone(input.scenes || []),
  };
  game.importedFromZip = {
    importedAt: nowIso(),
    summary: input.importSummary || null,
  };

  const sourceBody = story || events.map((event) => event.source_text || event.description).filter(Boolean).join("\n\n");
  if (sourceBody) {
    game.sourceTexts.push({
      id: createId(store, "text", "txt-"),
      title: "source text",
      body: sourceBody,
      assignedUserIds: studentIds.slice(),
      assignToAllStudents: true,
      createdAt: nowIso(),
    });
  }

  if (game.argumentModelVersion === 2) {
    game.puzzleData.argumentModelVersion = 2;
    if (game.evidenceModelVersion === 1) game.puzzleData.evidenceModelVersion = 1;
    game.puzzleData.semanticArguments = semanticArguments.catalogue(events);
    // Teachers opt individual word pieces into evidence after import. Requiring
    // none by default avoids turning every connection into an evidence task.
    game.puzzleData.evidenceRequiredPieceIds = [];
  }

  const seenNodeIds = new Set();
  const addImportedNode = (node) => {
    if (seenNodeIds.has(node.id)) return;
    seenNodeIds.add(node.id);
    game.nodes.push({
      ...node,
      ownerIds: studentIds.slice(),
      ownedByAllStudents: true,
      createdAt: nowIso(),
    });
  };

  events
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .forEach((event, eventIndex) => {
      const eventId = safeImportedId(event.id, `event-${eventIndex + 1}`);
      const actionNodeId = `${eventId}:action`;
      addImportedNode({
        id: actionNodeId,
        label: String(event.trigger || `Event ${eventIndex + 1}`),
        type: "action",
      });

      importedEventArguments(event).filter(arg => game.puzzleData.argumentModelVersion !== 2 || game.puzzleData.semanticArguments.some(piece => piece.occurrences.some(occ => occ.id === `${event.id}:${arg.role}`))).forEach((arg) => {
        const targetNodeId = `${eventId}:${arg.role}`;
        addImportedNode({
          id: targetNodeId,
          label: arg.value,
          type: arg.role,
        });
        game.goldEdges.push({
          id: `gold-${eventId}-${arg.role}`,
          source: actionNodeId,
          target: targetNodeId,
          label: importedRelationLabel(arg.role),
        });
      });
    });

  for (const argument of game.puzzleData.semanticArguments || []) {
    addImportedNode({ id: argument.id, label: argument.value, type: "argument" });
  }

  return {
    game: getGameView(store, gameId, teacherId),
    imported: {
      title: game.title,
      sourceTextCount: game.sourceTexts.length,
      nodeCount: game.nodes.length,
      goldEdgeCount: game.goldEdges.length,
      startingEdgeCount: game.startingEdges.length,
      eventCount: events.length,
      imageCount: input.importSummary?.imageCount || 0,
    },
  };
}

function ensureParticipation(game, userId) {
  if (!game.participation[userId]) game.participation[userId] = emptyParticipation();
  return game.participation[userId];
}

function configureEvidenceRequirements(store, gameId, teacherId, input = {}) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  if (game.phase !== PHASES.SETUP) fail(409, "Evidence requirements can only be changed during setup.");
  if (game.puzzleData?.argumentModelVersion !== 2) fail(409, "Import a puzzle before choosing evidence requirements.");
  const supplied = input.pieceIds;
  if (!Array.isArray(supplied) || supplied.some(id => typeof id !== "string")) fail(400, "pieceIds must be an array of puzzle piece IDs.");
  const selected = new Set(supplied);
  if (selected.size !== supplied.length) fail(400, "Evidence requirements cannot contain duplicate puzzle pieces.");
  const pieces = game.puzzleData.semanticArguments || [];
  const known = new Set(pieces.map(piece => piece.id));
  if ([...selected].some(id => !known.has(id))) fail(400, "Evidence requirements contain an unknown puzzle piece.");
  game.puzzleData.evidenceRequiredPieceIds = pieces.filter(piece => selected.has(piece.id)).map(piece => piece.id);
  return getGameView(store, gameId, teacherId);
}

function ownerNames(store, node) {
  if (node.ownedByAllStudents && !(node.ownerIds || []).length) return ["All students"];
  return (node.ownerIds || []).map((userId) => requireUser(store, userId).username);
}

function playerSummaries(store, game) {
  const ids = [game.teacherId, ...game.players];
  return ids.map((userId) => publicUser(requireUser(store, userId)));
}

function currentTurnUserId(game) {
  const order = game.turn?.order || [];
  if (!order.length) return null;
  return order[game.turn.index % order.length] || null;
}

function proposalForView(proposal, revealScore) {
  const copy = deepClone(proposal);
  if (!revealScore) delete copy.score;
  return copy;
}

function initRoundRobin(game, phase) {
  const order = game.players.slice();
  game.turn = {
    phase,
    order,
    index: 0,
    updatedAt: nowIso(),
  };
  order.forEach((userId) => ensureParticipation(game, userId));
}

function advanceTurn(game) {
  const order = game.turn?.order || [];
  if (!order.length) return;
  game.turn.index = (game.turn.index + 1) % order.length;
  game.turn.updatedAt = nowIso();
}

function visibleEdgesForNodes(edges, visibleNodeIds) {
  return edges.filter((edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target));
}

// Review the scored snapshot in both phases. Corrections can replace a live
// edge while keeping its ID, so never resolve a scored edge via sharedEdges.
// The grader scores role assignments. A displayed pair passes only if both did.
function collaborativeReview(game, score) {
  const groups = new Map(), connections = [], nodes = new Map(), scenes = [];
  const analysisIndexes = []; // Teacher-only links to the original scoring records.
  const positions = new Map((game.collaborativePuzzleProgress?.loosePieces || []).map(p => [p.pieceId, p]));
  if (game.puzzleData?.argumentModelVersion === 2) {
    // Historical boards may store positions under a pre-canonical piece ID.
    for (const p of game.collaborativePuzzleProgress?.loosePieces || []) {
      const id = semanticArguments.semanticTarget(game,p.pieceId);
      if (!positions.has(id)) positions.set(id,p);
    }
  }
  const events = new Map((game.puzzleData?.events || []).map(event => [event.id, event]));
  const sceneIndexes = new Map();
  function node(id) {
    // Older piece IDs encode the solution event and role.
    if (!nodes.has(id)) {
      const position = positions.get(id);
      nodes.set(id, { id: "piece-"+nodes.size, label: nodeLabel(game,id),
        left: position?.left, top: position?.top, ownerIds: [], type: "concept" });
    }
    return nodes.get(id).id;
  }
  function sceneFor(event) {
    const index = event?.scene_index;
    if (index == null) return;
    if (!sceneIndexes.has(index)) {
      const source = game.puzzleData.scenes || [];
      const scene = source.find(s => s.order === index) || source[index];
      if (!scene) return;
      sceneIndexes.set(index, scenes.length);
      scenes.push({ order: scenes.length, title: event.trigger, image_data_url: scene.image_data_url,
        image_url: scene.image_url, image_path: scene.image_path });
    }
    return sceneIndexes.get(index);
  }
  for (const [index, {edge:original, status}] of (score?.edgeAnalyses || []).entries()) {
    const eventId = puzzleEventIdForActionNode(original.source);
    const correct = status === "correct";
    if (!eventId) {
      analysisIndexes.push([index]);
      connections.push({a:node(original.source), b:node(original.target), action:original.label,
        eventId: original.id, correct, focusIds: correct ? [] : discussionEventIdsForIssue({edge:original})});
      continue;
    }
    const group = groups.get(eventId) || [];
    group.push({index, piece:original.target, role:importedRoleForRelationLabel(original.label), correct});
    groups.set(eventId,group);
  }
  const roles = ["agent","patient","location","time"];
  for (const [eventId, group] of groups) {
    // Historical multi-argument submissions use the same first endpoint as StoryReview.
    const [first,...rest] = group.sort((a,b) => roles.indexOf(a.role)-roles.indexOf(b.role));
    const event = events.get(eventId);
    for (const other of rest) {
      if (first.piece === other.piece) continue;
      const correct = first.correct && other.correct;
      analysisIndexes.push([first.index, other.index]);
      connections.push({a:node(first.piece), b:node(other.piece), eventId, correct,
        endpoints:[first.correct, other.correct],
        action:event?.trigger || nodeLabel(game,eventId+":action"), scene:sceneFor(event),
        focusIds:correct ? [] : [eventId]});
    }
  }
  return {connections, analysisIndexes, nodes:[...nodes.values()], scenes, assignments:groups.size > 0};
}

function studentScoringView(store, game) {
  const score = game.scoring.phase2;
  const review = collaborativeReview(game, score);
  const focus = game.discussion?.focusEventId;
  const correcting = game.phase === PHASES.CORRECTIONS;
  const visibleFocus = !correcting && review.connections.some(c => c.focusIds.includes(focus));
  // Allowlist the score and media. Raw analyses, puzzle roles, proposal metadata
  // and correction options all contain parts of the answer key.
  return deepClone({
    id:game.id, title:game.title, joinCode:game.joinCode, phase:game.phase, teacherId:game.teacherId,
    players:playerSummaries(store,game), sourceTexts:game.sourceTexts, chat:game.chat,
    constructionRevision:game.constructionRevision, currentTurnUserId:correcting ? currentTurnUserId(game) : null, turn:game.turn,
    nodes:review.nodes, sharedEdges:[], startingEdges:[], goldEdges:[], proposals:[],
    collaborativeRecentMoves:[], collaborativeLastUndo:null, collaborativeConstructionUndoAvailable:false,
    collaborativePuzzleProgress:null, puzzleProgress:null, finalResults:null,
    // The Corrections tab needs the public choices and approval state only.
    // Option actions, grading flags and affected solution IDs stay server-side.
    correctionChoices:correcting ? game.correctionChoices.map(({id,prompt,status,options}) => ({
      id,prompt,status,options:options.map(({id,label,hint}) => ({id,label,hint})),
    })) : [],
    corrections:correcting ? game.corrections.map(({id,choiceId,requestedBy,status,requiredApprovals,approvals,hintPenalty,scoreAwarded}) =>
      ({id,choiceId,requestedBy,status,requiredApprovals,approvals,hintPenalty,scoreAwarded})) : [],
    puzzleData:game.puzzleData ? {events:[], scenes:review.scenes} : null,
    discussion:correcting ? emptyDiscussion() : {...game.discussion, focusEventId:visibleFocus ? focus : ""},
    scoring:{phase2:score && {precision:score.precision, recall:score.recall, f1:score.f1,
      correctEdgeCount:score.correctEdgeCount, assignments:review.assignments, connections:review.connections}},
  });
}

function getGameView(store, gameId, userId) {
  const game = requireGame(store, gameId);
  const user = ensureGameAccess(store, game, userId);
  const isTeacher = game.teacherId === user.id;
  const reviewing = game.phase === PHASES.SCORING || game.phase === PHASES.CORRECTIONS;
  if (!isTeacher && reviewing) return studentScoringView(store, game);
  const privateStudentView = !isTeacher && (game.phase === PHASES.SETUP || game.phase === PHASES.INITIAL);

  let sourceTexts = game.sourceTexts;
  let nodes = game.nodes;
  let sharedEdges = game.sharedEdges;
  let startingEdges = game.startingEdges;

  if (privateStudentView) {
    const visibleNodeIds = new Set(
      game.nodes
        .filter((node) => node.ownedByAllStudents || (node.ownerIds || []).includes(user.id))
        .map((node) => node.id),
    );
    sourceTexts = game.sourceTexts.filter((text) => (
      text.assignToAllStudents || (text.assignedUserIds || []).includes(user.id)
    ));
    nodes = game.nodes.filter((node) => visibleNodeIds.has(node.id));
    sharedEdges = visibleEdgesForNodes(game.sharedEdges, visibleNodeIds);
    startingEdges = visibleEdgesForNodes(game.startingEdges, visibleNodeIds);
  }

  const proposals = isTeacher || game.phase !== PHASES.INITIAL
    ? game.proposals
    : game.proposals.filter((proposal) => proposal.playerId === user.id);

  const revealGold = isTeacher || game.phase === PHASES.FINAL;

  return deepClone({
    id: game.id,
    title: game.title,
    joinCode: game.joinCode,
    teacherId: game.teacherId,
    phase: game.phase,
    constructionRevision: game.constructionRevision,
    collaborativeRecentMoves: privateStudentView ? [] : game.collaborativeRecentMoves,
    collaborativeLastUndo: privateStudentView ? null : game.constructionLastUndo,
    currentTurnUserId: currentTurnUserId(game),
    turn: game.turn,
    players: playerSummaries(store, game),
    sourceTexts,
    nodes: nodes.map((node) => ({
      ...node,
      ownerNames: ownerNames(store, node),
    })),
    startingEdges,
    sharedEdges,
    goldEdges: revealGold ? game.goldEdges : [],
    proposals: proposals.map((proposal) => proposalForView(proposal, revealGold)),
    chat: game.phase === PHASES.INITIAL ? [] : game.chat,
    correctionChoices: game.correctionChoices,
    corrections: game.corrections,
    ...(isTeacher && reviewing
      ? {collaborativeReview: collaborativeReview(game, game.scoring.phase2)} : {}),
    scoring: game.scoring,
    discussion: game.discussion,
    finalResults: game.finalResults,
    puzzleData: game.puzzleData?.argumentModelVersion === 2
      ? { ...game.puzzleData, evidenceSource: connectionEvidence.storySource(game) } : game.puzzleData,
      puzzleProgress: game.puzzleProgress?.[user.id] || null,
      collaborativePuzzleProgress: game.collaborativePuzzleProgress
        ? normalizePuzzleProgress(game.collaborativePuzzleProgress)
        : collaborativePuzzleProgressFromSharedEdges(game, null),
      collaborativeConstructionUndoAvailable: game.phase === PHASES.COLLABORATIVE
        && game.collaborativeConstructionHistory.length > 0,
      puzzleProgressByUser: isTeacher ? game.puzzleProgress : undefined,
    participation: game.participation,
  });
}

function normalizePendingLinks(input, nodes, slots) {
  const groups = new Map();
  for (const slot of slots) {
    const id = String(slot.slotId).split(":").slice(0,-1).join(":");
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(slot.pieceId);
  }
  const seen = new Set([...groups.values()].filter(ids => ids.length === 2).map(ids => JSON.stringify(ids.sort())));
  const result = [];
  for (const pair of input) {
    const { a, b } = pair || {};
    if (!nodes.has(a) || !nodes.has(b) || a === b) continue;
    const key = JSON.stringify([a,b].sort());
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({a,b});
  }
  return result;
}

function normalizePuzzleProgress(input = {}, { privateEvidence = false } = {}) {
  const progress = input.progress && typeof input.progress === "object" ? input.progress : input;
  const slots = Array.isArray(progress.slots) ? progress.slots : [];
  const loosePieces = Array.isArray(progress.loosePieces) ? progress.loosePieces : [];
  const placedEvents = Array.isArray(progress.placedEvents) ? progress.placedEvents : [];
  const loosePieceIds = new Set(
    loosePieces
      .map((piece) => String(piece.pieceId || piece.argumentId || "").trim())
      .filter(Boolean),
  );
  const placedPieceIds = new Set();
  return {
    version: Number(progress.version) || 1,
    ...(Array.isArray(progress.pendingLinks) ? { pendingLinks: normalizePendingLinks(progress.pendingLinks, loosePieceIds, slots) } : {}),
    ...(privateEvidence && Object.prototype.hasOwnProperty.call(progress, "evidence") ? { evidence: deepClone(progress.evidence) } : {}),
    placedEvents: placedEvents
      .map((event) => ({
        eventId: String(event.eventId || "").trim(),
        left: String(event.left || "").trim(),
        top: String(event.top || "").trim(),
      }))
      .filter((event) => event.eventId),
    slots: slots
      .map((slot) => {
        const slotId = String(slot.slotId || "").trim();
        const pieceId = String(slot.pieceId || "").trim();
        const explicitMode = String(slot.mode || slot.placement || "").trim();
        let mode = explicitMode === "connected" || explicitMode === "placed" ? explicitMode : "";
        if (!mode && loosePieceIds.has(pieceId)) mode = "connected";
        if (!mode && placedPieceIds.has(pieceId)) mode = "connected";
        if (!mode) mode = "placed";
        if (mode === "placed" && pieceId) placedPieceIds.add(pieceId);
        return { slotId, pieceId, mode };
      })
      .filter((slot) => slot.slotId && slot.pieceId),
    loosePieces: loosePieces
      .map((piece) => ({
        pieceId: String(piece.pieceId || piece.argumentId || "").trim(),
        left: String(piece.left || "").trim(),
        top: String(piece.top || "").trim(),
      }))
      .filter((piece) => piece.pieceId),
    savedAt: nowIso(),
  };
}

function importedRoleForRelationLabel(label) {
  const normalized = String(label || "").trim();
  return ["agent", "patient", "location", "time"]
    .find((role) => importedRelationLabel(role) === normalized) || "";
}

function puzzleEventIdForActionNode(nodeId) {
  const id = String(nodeId || "").trim();
  return id.endsWith(":action") ? id.slice(0, -":action".length) : "";
}

function edgeFromPuzzleProgressSlot(slot) {
  const slotId = String(slot?.slotId || "").trim();
  const pieceId = String(slot?.pieceId || "").trim();
  const divider = slotId.lastIndexOf(":");
  if (divider < 0 || !pieceId) return null;
  const eventId = slotId.slice(0, divider);
  const role = slotId.slice(divider + 1);
  const label = importedRelationLabel(role);
  if (!eventId || !label) return null;
  return {
    source: `${eventId}:action`,
    target: pieceId,
    label,
  };
}

function edgeIdentity(edge) {
  return [edge?.source, edge?.target, edge?.label]
    .map((value) => String(value || "").trim())
    .join("\u0000");
}

function defaultCollaborativeEventPosition(index) {
  return {
    left: "28px",
    top: `${28 + index * 446}px`,
  };
}

function collaborativePuzzleProgressFromSharedEdges(game, seedProgress = null) {
  if (!game.puzzleData?.events?.length) return null;
  const normalizedSeed = seedProgress ? normalizePuzzleProgress(seedProgress) : { placedEvents: [], slots: [], loosePieces: [] };
  const sharedEdgeKeys = new Set((game.sharedEdges || []).map(edgeIdentity));
  const knownNodeIds = new Set((game.nodes || []).map((node) => node.id));
  const slotById = new Map();
  const eventIds = new Set();

  (normalizedSeed.slots || []).forEach((slot) => {
    const edge = edgeFromPuzzleProgressSlot(slot);
    if (!edge || !sharedEdgeKeys.has(edgeIdentity(edge))) return;
    if (!knownNodeIds.has(edge.source) || !knownNodeIds.has(edge.target)) return;
    slotById.set(slot.slotId, slot);
    const eventId = puzzleEventIdForActionNode(edge.source);
    if (eventId) eventIds.add(eventId);
  });

  (game.sharedEdges || []).forEach((edge) => {
    const eventId = puzzleEventIdForActionNode(edge.source);
    const role = importedRoleForRelationLabel(edge.label);
    if (!eventId || !role || !knownNodeIds.has(edge.target)) return;
    const slotId = `${eventId}:${role}`;
    if (!knownNodeIds.has(slotId)) return;
    if (!slotById.has(slotId)) slotById.set(slotId, { slotId, pieceId: String(edge.target) });
    eventIds.add(eventId);
  });

  const placedById = new Map();
  (normalizedSeed.placedEvents || []).forEach((event) => {
    if (!event.eventId) return;
    placedById.set(event.eventId, event);
  });
  [...eventIds].forEach((eventId) => {
    if (placedById.has(eventId)) return;
    placedById.set(eventId, {
      eventId,
      ...defaultCollaborativeEventPosition(placedById.size),
    });
  });

  return {
    version: 2,
    placedEvents: [...placedById.values()],
    slots: [...slotById.values()],
    ...(normalizedSeed.pendingLinks ? {pendingLinks: normalizedSeed.pendingLinks} : {}),
    loosePieces: (normalizedSeed.loosePieces || [])
      .filter((piece) => normalizedSeed.pendingLinks || [...slotById.values()].some((slot) => slot.pieceId === piece.pieceId)),
    savedAt: nowIso(),
  };
}

function puzzleProgressForAcceptedProposal(game, proposal) {
  if (!proposal?.metadata?.puzzleProgress) return null;
  const progress = normalizePuzzleProgress(proposal.metadata.puzzleProgress);
  const proposalEdgeKeys = new Set(graphEdgesFromChange(game, proposal.change).map(edgeIdentity));
  if (!proposalEdgeKeys.size) return null;

  const slots = progress.slots.filter((slot) => {
    const edge = edgeFromPuzzleProgressSlot(slot);
    return edge && proposalEdgeKeys.has(edgeIdentity(edge));
  });
  if (!slots.length) return null;

  const eventIds = new Set();
  const pieceIds = new Set();
  slots.forEach((slot) => {
    const edge = edgeFromPuzzleProgressSlot(slot);
    const eventId = puzzleEventIdForActionNode(edge?.source);
    if (eventId) eventIds.add(eventId);
    pieceIds.add(slot.pieceId);
  });

  return {
    version: 2,
    placedEvents: progress.placedEvents.filter((event) => eventIds.has(event.eventId)),
    slots,
    loosePieces: progress.loosePieces.filter((piece) => pieceIds.has(piece.pieceId)),
  };
}

function mergePuzzleProgress(baseProgress = null, overlayProgress = null) {
  const base = baseProgress ? normalizePuzzleProgress(baseProgress) : { placedEvents: [], slots: [], loosePieces: [] };
  const overlay = overlayProgress ? normalizePuzzleProgress(overlayProgress) : { placedEvents: [], slots: [], loosePieces: [] };
  const placedById = new Map();
  const slotById = new Map();
  const looseById = new Map();

  base.placedEvents.forEach((event) => placedById.set(event.eventId, event));
  base.slots.forEach((slot) => slotById.set(slot.slotId, slot));
  base.loosePieces.forEach((piece) => looseById.set(piece.pieceId, piece));
  overlay.placedEvents.forEach((event) => placedById.set(event.eventId, event));
  overlay.slots.forEach((slot) => slotById.set(slot.slotId, slot));
  overlay.loosePieces.forEach((piece) => looseById.set(piece.pieceId, piece));

  return {
    version: 2,
    placedEvents: [...placedById.values()],
    slots: [...slotById.values()],
    loosePieces: [...looseById.values()],
  };
}

function savePuzzleProgress(store, gameId, userId, input = {}) {
  const game = requireGame(store, gameId);
  ensureGameAccess(store, game, userId);
  if (!game.puzzleData?.events?.length) fail(409, "This game does not have an imported puzzle.");
  let progress = normalizePuzzleProgress(input, { privateEvidence: game.puzzleData.argumentModelVersion === 2 });
  if (game.puzzleData.argumentModelVersion === 2) {
    if (requireUser(store, userId).role === "student" && game.phase !== PHASES.INITIAL) fail(409, "Private drafts are only editable during Initial Proposals.");
    semanticArguments.validateProgress(game, progress, fail);
    progress = connectionEvidence.validateEvidence(game, progress, fail);
  }
  game.puzzleProgress[userId] = progress;
  return deepClone(progress);
}

function getPuzzleProgress(store, gameId, userId) {
  const game = requireGame(store, gameId);
  ensureGameAccess(store, game, userId);
  return deepClone(game.puzzleProgress?.[userId] || null);
}

function saveCollaborativePuzzleProgress(store, gameId, userId, input = {}) {
  const game = requireGame(store, gameId);
  const user = ensureGameAccess(store, game, userId);
  if (user.role !== "student") fail(403, "Only students update the collaborative puzzle board.");
  if (game.phase !== PHASES.COLLABORATIVE) fail(409, "Collaborative board edits are only open during Collaborative Construction.");
  if (currentTurnUserId(game) !== userId) fail(409, "It is not your turn.");
  if (!game.puzzleData?.events?.length) fail(409, "This game does not have an imported puzzle.");

  game.collaborativePuzzleProgress = collaborativePuzzleProgressFromSharedEdges(game, input);
  bumpConstructionRevision(game);
  return deepClone(game.collaborativePuzzleProgress);
}

function involvedNodeIdsForChange(game, change) {
  const ids = new Set();
  if (change.action === "batch") {
    change.changes.forEach((childChange) => {
      involvedNodeIdsForChange(game, childChange).forEach((nodeId) => ids.add(nodeId));
    });
  } else if (change.action === "add") {
    ids.add(change.edge.source);
    ids.add(change.edge.target);
  } else if (change.action === "remove") {
    const edge = game.sharedEdges.find((candidate) => candidate.id === change.edgeId);
    if (!edge) fail(400, "Unknown edge for removal.");
    ids.add(edge.source);
    ids.add(edge.target);
  } else if (change.action === "update") {
    const edge = game.sharedEdges.find((candidate) => candidate.id === change.edgeId);
    if (!edge) fail(400, "Unknown edge for update.");
    ids.add(edge.source);
    ids.add(edge.target);
    ids.add(change.edge.source);
    ids.add(change.edge.target);
  }
  return [...ids];
}

function playerOwnsAnyNode(game, userId, nodeIds) {
  return nodeIds.some((nodeId) => {
    const node = game.nodes.find((candidate) => candidate.id === nodeId);
    return Boolean(node?.ownedByAllStudents || node?.ownerIds?.includes(userId));
  });
}

function normalizeGraphChange(store, game, input = {}, options = {}) {
  const action = String(input.action || "").trim();
  if (!["add", "remove", "update", "batch"].includes(action)) fail(400, "Proposal action must be add, remove, update, or batch.");

  if (action === "batch") {
    const changes = Array.isArray(input.changes) ? input.changes : [];
    if (!changes.length && !options.allowEmptyBatch) fail(400, "A puzzle proposal must contain at least one placed piece.");
    return {
      action,
      changes: changes.map((change) => normalizeGraphChange(store, game, change, options)),
    };
  }

  if (action === "add") {
    return {
      action,
      edge: normalizeEdgeInput(game, input.edge || input, createId(store, "edge", "e")),
    };
  }
  if (action === "remove") {
    const edgeId = String(input.edgeId || input.id || "").trim();
    if (!edgeId) fail(400, "Remove proposals require an edge id.");
    if (!game.sharedEdges.some((edge) => edge.id === edgeId)) fail(400, "Unknown edge for removal.");
    return { action, edgeId };
  }

  const edgeId = String(input.edgeId || input.id || "").trim();
  if (!edgeId) fail(400, "Update proposals require an edge id.");
  if (!game.sharedEdges.some((edge) => edge.id === edgeId)) fail(400, "Unknown edge for update.");
  return {
    action,
    edgeId,
    edge: normalizeEdgeInput(game, { ...(input.edge || input), id: edgeId }, edgeId),
  };
}

function submitProposal(store, gameId, userId, input = {}) {
  const game = requireGame(store, gameId);
  const user = ensureGameAccess(store, game, userId);
  if (user.role !== "student") fail(403, "Only students submit proposals.");
  if (game.phase !== PHASES.INITIAL) fail(409, "Proposals are only open during Initial Proposals.");

  if (game.puzzleData?.argumentModelVersion === 2) {
    if (input.metadata?.type !== "puzzle-board" || input.metadata.argumentModelVersion !== 2) fail(400, "This game requires a semantic puzzle proposal.");
    let progress = semanticArguments.validateProgress(game, normalizePuzzleProgress(input.metadata.puzzleProgress || {}, { privateEvidence: true }), fail);
    progress = connectionEvidence.validateEvidence(game, progress, fail, game.puzzleData.evidenceModelVersion === 1);
    if (!progress.slots.length) fail(400, "Place at least one argument before submitting.");
    const changes = progress.slots.map(slot => ({ action: "add", edge: edgeFromPuzzleProgressSlot(slot) }));
    const supplied = input.change?.changes || [];
    if (input.change?.action !== "batch" || supplied.length !== changes.length || changes.some(item => supplied.filter(candidate => candidate.action === "add" && edgeIdentity(candidate.edge) === edgeIdentity(item.edge)).length !== 1)) fail(400, "Proposal connections do not match its snapshot.");
    input = { ...input, change: { action: "batch", changes }, metadata: { ...semanticArguments.submissionMetadata(game, progress), type: "puzzle-board", argumentModelVersion: 2, ...(game.puzzleData.evidenceModelVersion === 1 ? { evidenceModelVersion: 1 } : {}), puzzleProgress: progress } };
  }
  const isPuzzleProposal = input.metadata?.type === "puzzle-board";
  const filledPuzzleSlots = Number(input.metadata?.puzzle?.filledCount || input.metadata?.filledCount || input.metadata?.placedCount || 0);
  const change = normalizeGraphChange(store, game, input.change || input, { allowEmptyBatch: isPuzzleProposal });
  const nodeIds = involvedNodeIdsForChange(game, change);
  if (isPuzzleProposal && filledPuzzleSlots <= 0) {
    fail(400, "A puzzle proposal must contain at least one placed piece.");
  }
  if (nodeIds.length && !playerOwnsAnyNode(game, userId, nodeIds)) {
    fail(403, "A proposal must involve at least one node you own.");
  }
  if (!nodeIds.length && !isPuzzleProposal) fail(403, "A proposal must involve at least one node you own.");

  const proposal = {
    id: createId(store, "proposal", "p"),
    playerId: userId,
    change,
    rationale: String(input.rationale || "").trim(),
    metadata: input.metadata ? deepClone(input.metadata) : null,
    status: "submitted",
    createdAt: nowIso(),
    executedAt: null,
  };
  let replacedPrevious = false;
  if (isPuzzleProposal) {
    const proposalCount = game.proposals.length;
    game.proposals = game.proposals.filter((candidate) => !(
      candidate.playerId === userId
      && candidate.status === "submitted"
      && candidate.metadata?.type === "puzzle-board"
    ));
    replacedPrevious = game.proposals.length !== proposalCount;
  }
  game.proposals.push(proposal);
  if (!replacedPrevious) ensureParticipation(game, userId).proposalsSubmitted += 1;
  return deepClone(proposal);
}

function applyGraphChange(game, change) {
  if (change.action === "batch") {
    change.changes.forEach((childChange) => applyGraphChange(game, childChange));
    return;
  }
  if (change.action === "add") {
    if (!game.sharedEdges.some((edge) => edge.id === change.edge.id)) {
      game.sharedEdges.push(deepClone(change.edge));
    }
    return;
  }
  if (change.action === "remove") {
    game.sharedEdges = game.sharedEdges.filter((edge) => edge.id !== change.edgeId);
    return;
  }
  if (change.action === "update") {
    const index = game.sharedEdges.findIndex((edge) => edge.id === change.edgeId);
    if (index < 0) fail(400, "Unknown edge for update.");
    game.sharedEdges[index] = deepClone({ ...change.edge, id: change.edgeId });
  }
}

function graphEdgesFromChange(game, change) {
  if (!change) return [];
  if (change.action === "batch") return (change.changes || []).flatMap((childChange) => graphEdgesFromChange(game, childChange));
  if (["add", "update"].includes(change.action) && change.edge) return [change.edge];
  if (change.action === "remove") {
    const edge = game.sharedEdges.find((candidate) => candidate.id === change.edgeId);
    return edge ? [edge] : [];
  }
  return [];
}

function nodeScoresForScore(game, score) {
  const correctGoldEdgeIds = new Set(
    (score.edgeAnalyses || [])
      .filter((item) => item.status === "correct" && item.goldEdgeId)
      .map((item) => item.goldEdgeId),
  );
  const nodeTotals = new Map();

  const addEdgeToNode = (nodeId, isCorrect) => {
    if (!nodeTotals.has(nodeId)) {
      nodeTotals.set(nodeId, { correctEdgeCount: 0, totalEdgeCount: 0 });
    }
    const total = nodeTotals.get(nodeId);
    total.totalEdgeCount += 1;
    if (isCorrect) total.correctEdgeCount += 1;
  };

  game.goldEdges.forEach((edge) => {
    const isCorrect = correctGoldEdgeIds.has(edge.id);
    addEdgeToNode(edge.source, isCorrect);
    addEdgeToNode(edge.target, isCorrect);
  });

  return [...nodeTotals.entries()].map(([nodeId, total]) => ({
    nodeId,
    label: nodeLabel(game, nodeId),
    type: game.nodes.find((node) => node.id === nodeId)?.type || "",
    correctEdgeCount: total.correctEdgeCount,
    totalEdgeCount: total.totalEdgeCount,
    score: total.totalEdgeCount ? total.correctEdgeCount / total.totalEdgeCount : 0,
  }));
}

function scoreGameGraph(game, edges) {
  if (game.puzzleData?.argumentModelVersion !== 2) return scoreGraph(edges, game.goldEdges);
  const canonical = edge => ({ ...edge, target: semanticArguments.semanticTarget(game, edge.target) });
  return scoreGraph(edges.map(canonical), game.goldEdges.map(canonical));
}

function scoreProposal(store, gameId, teacherId, proposalId) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  const proposal = game.proposals.find((candidate) => candidate.id === proposalId);
  if (!proposal) fail(404, "Proposal not found.");
  if (!game.goldEdges.length) fail(409, "Import a ZIP or add gold edges before scoring proposals.");

  const score = {
    ...(proposal.metadata?.argumentModelVersion === 2
      ? scoreGameGraph(game, graphEdgesFromChange(game, proposal.change))
      : scoreGraph(graphEdgesFromChange(game, proposal.change), game.goldEdges)),
    scoredAt: nowIso(),
    scoredBy: teacherId,
  };
  score.nodeScores = nodeScoresForScore(game, score);
  proposal.score = score;
  return getGameView(store, gameId, teacherId);
}

function collaborativeConstructionSnapshot(game) {
  return {
    sharedEdges: deepClone(game.sharedEdges),
    collaborativePuzzleProgress: deepClone(game.collaborativePuzzleProgress),
    proposals: deepClone(game.proposals),
    participation: deepClone(game.participation),
    turn: deepClone(game.turn),
  };
}

function recordCollaborativeConstructionSnapshot(game) {
  if (!Array.isArray(game.collaborativeConstructionHistory)) game.collaborativeConstructionHistory = [];
  game.collaborativeConstructionHistory.push(collaborativeConstructionSnapshot(game));
}

function executeProposal(store, gameId, userId, proposalId) {
  const game = requireGame(store, gameId);
  const user = ensureGameAccess(store, game, userId);
  if (user.role !== "student") fail(403, "Only students execute proposals.");
  if (game.phase !== PHASES.COLLABORATIVE) fail(409, "Proposal execution is only open during Collaborative Construction.");
  if (currentTurnUserId(game) !== userId) fail(409, "It is not your turn.");

  const proposal = game.proposals.find((candidate) => candidate.id === proposalId);
  if (!proposal) fail(404, "Proposal not found.");
  if (proposal.playerId !== userId) fail(403, "You may only execute your own Phase 1 proposals.");
  if (proposal.status !== "submitted") fail(409, "That proposal has already been executed or closed.");

  recordCollaborativeConstructionSnapshot(game);
  applyGraphChange(game, proposal.change);
  if (game.puzzleData?.events?.length) {
    const acceptedProgress = puzzleProgressForAcceptedProposal(game, proposal);
    game.collaborativePuzzleProgress = collaborativePuzzleProgressFromSharedEdges(
      game,
      mergePuzzleProgress(game.collaborativePuzzleProgress, acceptedProgress),
    );
  }
  proposal.status = "executed";
  proposal.executedAt = nowIso();
  ensureParticipation(game, userId).proposalsExecuted += 1;
  advanceTurn(game);
  constructionHistory.recordTurn(game, user, game.collaborativeConstructionHistory.at(-1), {}, "proposal");
  return getGameView(store, gameId, userId);
}

function proposalContainsEdge(proposal, source, target, label) {
  const changes = proposal.change?.action === "batch"
    ? proposal.change.changes || []
    : [proposal.change];
  return changes.some((change) => {
    const edge = change?.edge || change;
    return edge
      && edge.source === source
      && edge.target === target
      && String(edge.label || "") === label;
  });
}

function executeNodeMove(store, gameId, userId, input = {}) {
  const game = requireGame(store, gameId);
  const user = ensureGameAccess(store, game, userId);
  if (user.role !== "student") fail(403, "Only students make moves.");
  if (game.phase !== PHASES.COLLABORATIVE) fail(409, "Moves are only open during Collaborative Construction.");
  if (currentTurnUserId(game) !== userId) fail(409, "It is not your turn.");

  const source = String(input.source || "");
  const target = String(input.target || "");
  const label = String(input.label || "").trim();
  if (!label) fail(400, "A move needs a relationship label.");
  const nodeIds = new Set(game.nodes.map((node) => node.id));
  if (!nodeIds.has(source)) fail(400, `Unknown node: ${source}.`);
  if (!nodeIds.has(target)) fail(400, `Unknown node: ${target}.`);

  const origin = input.origin === "board" ? "board" : "proposal";
  if (origin === "proposal") {
    const fromOwnProposal = game.proposals.some((proposal) => (
      proposal.playerId === userId && proposalContainsEdge(proposal, source, target, label)
    ));
    if (!fromOwnProposal) fail(403, "That connection is not part of one of your proposals.");
  }

  const exact = game.sharedEdges.find((edge) => (
    edge.source === source && edge.target === target && String(edge.label || "") === label
  ));
  if (exact) {
    fail(409, "That connection is already in the shared graph.");
  }
  const existing = game.sharedEdges.find((edge) => edge.source === source && (game.puzzleData?.argumentModelVersion === 2 ? String(edge.label || "") === label : edge.target === target))
    || (
      origin === "board" && game.puzzleData?.events?.length
        ? game.sharedEdges.find((edge) => edge.source === source && String(edge.label || "") === label)
        : null
    );
  if (existing) {
    recordCollaborativeConstructionSnapshot(game);
    existing.source = source;
    existing.target = target;
    existing.label = label;
  } else {
    recordCollaborativeConstructionSnapshot(game);
    game.sharedEdges.push({ id: createId(store, "edge", "e"), source, target, label });
  }
  if (game.puzzleData?.events?.length) {
    game.collaborativePuzzleProgress = collaborativePuzzleProgressFromSharedEdges(
      game,
      input.puzzleProgress || game.collaborativePuzzleProgress,
    );
  }

  ensureParticipation(game, userId).proposalsExecuted += 1;
  advanceTurn(game);
  constructionHistory.recordTurn(game, user, game.collaborativeConstructionHistory.at(-1), {}, "connection");
  return getGameView(store, gameId, userId);
}

// The classroom takes one connection per turn. Compare unordered node pairs,
// so replacing the event on a line counts once, and moving a card costs nothing.
function validateStoryTurn(previous, progress) {
  function pairs(slots) {
    const groups = new Map();
    for (const slot of slots) {
      const id = slot.slotId.slice(0, slot.slotId.lastIndexOf(":"));
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(slot.pieceId);
    }
    const result = new Map();
    for (const [eventId, ids] of groups) {
      // Older saves can include incomplete or multi-argument events.
      if (ids.length !== 2 || ids[0] === ids[1]) continue;
      result.set(JSON.stringify(ids.sort()), eventId);
    }
    return result;
  }
  const before = pairs(previous);
  const after = pairs(progress.slots);
  const changed = new Set([...before.keys(), ...after.keys()]);
  for (const key of changed) if (before.get(key) === after.get(key)) changed.delete(key);
  if (changed.size > 1) fail(400, "Change one connection per turn. Restore the other connections before submitting.");
}

function submitConstructionTurn(store, gameId, userId, input = {}) {
  const game = requireGame(store, gameId);
  const user = ensureGameAccess(store, game, userId);
  if (user.role !== "student") fail(403, "Only students submit construction turns.");
  const identity = constructionHistory.submissionIdentity(game, userId, input, fail);
  if (identity.duplicate) return getGameView(store, gameId, userId);
  if (game.phase !== PHASES.COLLABORATIVE) fail(409, "Turn submission is only open during Collaborative Construction.");
  if (currentTurnUserId(game) !== userId) fail(409, "It is not your turn.");

  const incomingProgress = game.puzzleData?.events?.length && input.puzzleProgress
    ? normalizePuzzleProgress(input.puzzleProgress) : null;
  if (incomingProgress && game.puzzleData.argumentModelVersion === 2) semanticArguments.validateProgress(game, incomingProgress, fail);
  // A pair is one story connection, represented by two existing scoring edges.
  // Only retire edges previously represented on this board, preserving other moves.
  const paired = Array.isArray(incomingProgress?.pendingLinks);
  const previous = game.collaborativePuzzleProgress?.slots || [];
  if (paired) validateStoryTurn(previous, incomingProgress);
  const nextEdges = paired ? incomingProgress.slots.map(edgeFromPuzzleProgressSlot).filter(Boolean) : [];
  recordCollaborativeConstructionSnapshot(game);
  if (paired) {
    const old = new Set(previous.map(edgeFromPuzzleProgressSlot).filter(Boolean).map(edgeIdentity));
    const keep = new Set(nextEdges.map(edgeIdentity));
    game.sharedEdges = game.sharedEdges.filter(edge => !old.has(edgeIdentity(edge)) || keep.has(edgeIdentity(edge)));
  }
  if (incomingProgress) game.collaborativePuzzleProgress = incomingProgress;
  const knownNodeIds = new Set(game.nodes.map((node) => node.id));
  for (const boardEdge of paired ? nextEdges : Array.isArray(input.boardEdges) ? input.boardEdges : []) {
    const edge = boardEdge?.edge || boardEdge;
    const source = String(edge?.source || "");
    const target = String(edge?.target || "");
    const label = String(edge?.label || "").trim();
    if (!source || !target || !label || !knownNodeIds.has(source) || !knownNodeIds.has(target)) continue;
    const exact = game.sharedEdges.find((candidate) => (
      candidate.source === source && candidate.target === target && String(candidate.label || "") === label
    ));
    if (exact) continue;
    const existing = game.sharedEdges.find((candidate) => candidate.source === source && (game.puzzleData?.argumentModelVersion === 2 ? String(candidate.label || "") === label : candidate.target === target));
    if (existing) {
      if (game.puzzleData?.argumentModelVersion === 2) existing.target = target;
      existing.label = label;
    } else {
      game.sharedEdges.push({ id: createId(store, "edge", "e"), source, target, label });
    }
    if (!paired) break;
  }
  ensureParticipation(game, userId).proposalsExecuted += 1;
  advanceTurn(game);
  constructionHistory.recordTurn(game, user, game.collaborativeConstructionHistory.at(-1), identity, "construction");
  return getGameView(store, gameId, userId);
}

function resetCollaborativeConstruction(store, gameId, teacherId) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  if (game.phase !== PHASES.COLLABORATIVE) fail(409, "Construction can only be reset during Collaborative Construction.");
  if (!game.players.length) fail(409, "Add at least one student before collaborative construction.");

  game.sharedEdges = deepClone(game.startingEdges);
  game.collaborativePuzzleProgress = collaborativePuzzleProgressFromSharedEdges(game, null);
  game.collaborativeConstructionHistory = [];
  constructionHistory.resetHistory(game);
  game.proposals.forEach((proposal) => {
    if (proposal.status === "executed") proposal.status = "submitted";
    delete proposal.executedAt;
  });
  game.players.forEach((userId) => {
    ensureParticipation(game, userId).proposalsExecuted = 0;
  });
  game.scoring = { phase2: null, final: null };
  game.discussion = emptyDiscussion();
  game.correctionChoices = [];
  game.corrections = [];
  game.finalResults = null;
  initRoundRobin(game, PHASES.COLLABORATIVE);
  return getGameView(store, gameId, teacherId);
}

function undoCollaborativeConstruction(store, gameId, userId) {
  const game = requireGame(store, gameId);
  ensureGameAccess(store, game, userId);
  if (game.phase !== PHASES.COLLABORATIVE) fail(409, "Construction moves can only be undone during Collaborative Construction.");
  if (!game.players.length) fail(409, "Add at least one student before collaborative construction.");
  const history = game.collaborativeConstructionHistory || [];
  if (!history.length) fail(409, "There are no collaborative construction moves to undo.");

  const previous = history.pop();
  game.sharedEdges = deepClone(previous.sharedEdges);
  game.collaborativePuzzleProgress = deepClone(previous.collaborativePuzzleProgress);
  game.proposals = deepClone(previous.proposals);
  game.participation = deepClone(previous.participation);
  game.turn = deepClone(previous.turn);
  constructionHistory.recordUndo(game, requireUser(store, userId), previous);
  return getGameView(store, gameId, userId);
}

function addChatMessage(store, gameId, userId, input = {}) {
  const game = requireGame(store, gameId);
  ensureGameAccess(store, game, userId);
  if (game.phase === PHASES.INITIAL) fail(409, "Chat is disabled during Initial Proposals.");
  const message = String(input.message || "").trim();
  if (!message) fail(400, "Chat message cannot be empty.");
  if (message.length > 1000) fail(400, "Chat message is too long.");

  const chat = {
    id: createId(store, "chat", "m"),
    userId,
    phase: game.phase,
    message,
    createdAt: nowIso(),
  };
  game.chat.push(chat);
  ensureParticipation(game, userId).chatsSent += 1;
  return deepClone(chat);
}

function deleteChatMessage(store, gameId, teacherId, chatId) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  const id = String(chatId || "").trim();
  const messageIndex = game.chat.findIndex((message) => message.id === id);
  if (messageIndex < 0) fail(404, "Chat message not found.");
  const [deleted] = game.chat.splice(messageIndex, 1);
  return {
    deletedChatId: deleted.id,
    game: getGameView(store, gameId, teacherId),
  };
}

function discussionEventIdForNode(nodeId) {
  const id = String(nodeId || "").trim();
  return id.includes(":") ? id.split(":")[0] : id;
}

function discussionEventIdsForIssue(issue) {
  const edge = issue.edge || {};
  const expected = issue.expected || {};
  return [...new Set([
    edge.source,
    edge.target,
    expected.source,
    expected.target,
  ].map(discussionEventIdForNode).filter(Boolean))];
}

function discussionEventCountsForScore(score) {
  const counts = new Map();
  const addIssue = (issue) => {
    discussionEventIdsForIssue(issue).forEach((eventId) => {
      counts.set(eventId, (counts.get(eventId) || 0) + 1);
    });
  };
  (score?.edgeAnalyses || [])
    .filter((analysis) => analysis.status !== "correct")
    .forEach(addIssue);
  (score?.missingEdges || []).forEach(addIssue);
  return counts;
}

function defaultDiscussionEventId(score) {
  return [...discussionEventCountsForScore(score).entries()]
    .sort((left, right) => (right[1] - left[1]) || left[0].localeCompare(right[0]))[0]?.[0] || "";
}

function discussionLeaderForEvent(game, eventId, preferredUserId = "") {
  if (preferredUserId && game.players.includes(preferredUserId)) {
    const ownsFocusedNode = game.nodes.some((node) => (
      discussionEventIdForNode(node.id) === eventId
      && (node.ownerIds || []).includes(preferredUserId)
    ));
    if (ownsFocusedNode) return preferredUserId;
  }

  const ownerCounts = new Map();
  game.nodes
    .filter((node) => discussionEventIdForNode(node.id) === eventId)
    .forEach((node) => {
      (node.ownerIds || []).forEach((ownerId) => {
        if (game.players.includes(ownerId)) ownerCounts.set(ownerId, (ownerCounts.get(ownerId) || 0) + 1);
      });
    });

  return [...ownerCounts.entries()]
    .sort((left, right) => (right[1] - left[1]) || game.players.indexOf(left[0]) - game.players.indexOf(right[0]))[0]?.[0]
    || game.players[0]
    || "";
}

function initializeDiscussion(game, score, updatedBy = "") {
  // Issue priority selects the initial leader only. Focus requires an explicit start.
  const leaderEvent = defaultDiscussionEventId(score);
  const previousLeader = game.discussion?.leaderUserId || "";
  game.discussion = {
    focusEventId: "",
    leaderUserId: discussionLeaderForEvent(game, leaderEvent),
    updatedBy,
    updatedAt: nowIso(),
  };
  noteDiscussionLeader(game, previousLeader, game.discussion.leaderUserId);
}

function updateDiscussionFocus(store, gameId, userId, input = {}) {
  const game = requireGame(store, gameId);
  const user = ensureGameAccess(store, game, userId);
  if (game.phase !== PHASES.SCORING) fail(409, "Discussion focus is only editable during Scoring and Discussion.");

  const discussion = game.discussion || emptyDiscussion();
  const isTeacher = game.teacherId === user.id;
  const isLeader = discussion.leaderUserId && discussion.leaderUserId === user.id;
  if (!isTeacher && !isLeader) fail(403, "Only the teacher or current discussion leader can change focus.");

  const score = game.scoring.phase2 || scoreGameGraph(game, game.sharedEdges);
  const allowedFocusIds = discussionEventCountsForScore(score);
  const changesFocus = Object.prototype.hasOwnProperty.call(input, "focusEventId");
  const requestedFocus = changesFocus ? String(input.focusEventId ?? "").trim() : discussion.focusEventId;
  // Several submitted relationships can share a discussion event. Keep the
  // exact selection within the fixed phase-two snapshot, including on reassignment.
  const connectionIndex = !requestedFocus ? undefined
    : changesFocus ? input.connectionIndex : discussion.connectionIndex;
  const connections = collaborativeReview(game, score).connections;
  if (connectionIndex !== undefined && (!Number.isInteger(connectionIndex) ||
      !connections[connectionIndex]?.focusIds.includes(requestedFocus))) {
    fail(400, "Unknown discussion item.");
  }
  if (requestedFocus && !isTeacher && !connections.some(c => c.focusIds.includes(requestedFocus))) {
    fail(400, "Unknown discussion item.");
  }
  if (requestedFocus && !allowedFocusIds.has(requestedFocus)) fail(400, "Unknown discussion item.");

  const wantsLeaderChange = Object.prototype.hasOwnProperty.call(input, "leaderUserId");
  if (wantsLeaderChange && !isTeacher) fail(403, "Only the teacher can assign the discussion leader.");
  const requestedLeader = String(input.leaderUserId || "").trim();
  if (requestedLeader && !game.players.includes(requestedLeader)) fail(400, "Discussion leader must be a student in this game.");

  game.discussion = {
    focusEventId: requestedFocus,
    ...(connectionIndex !== undefined ? {connectionIndex} : {}),
    leaderUserId: wantsLeaderChange
      ? requestedLeader
      : requestedFocus ? discussionLeaderForEvent(game, requestedFocus, discussion.leaderUserId) : discussion.leaderUserId,
    updatedBy: userId,
    updatedAt: nowIso(),
  };
  noteDiscussionLeader(game, discussion.leaderUserId, game.discussion.leaderUserId);
  return getGameView(store, gameId, userId);
}

function defaultCorrectionChoicesForScore(store, game, score) {
  const choices = [];
  score.edgeAnalyses
    .filter((analysis) => analysis.status !== "correct")
    .forEach((analysis) => {
      const edge = analysis.edge;
      const expected = analysis.expected;
      const options = [];
      if (analysis.status === "reversed" && expected) {
        options.push({
          id: "reverse",
          label: `Reverse direction: ${nodeLabel(game, expected.source)} -> ${nodeLabel(game, expected.target)}`,
          hint: "The arrow should point from the cause or actor toward the affected concept.",
          correct: true,
          action: { type: "replaceEdge", edgeId: edge.id, edge: expected },
        });
      }
      if (analysis.status === "wrongly_labeled" && expected) {
        options.push({
          id: "relabel",
          label: `Change label to "${expected.label}"`,
          hint: "Keep the same nodes and compare only the relationship phrase.",
          correct: true,
          action: { type: "replaceEdge", edgeId: edge.id, edge: expected },
        });
      }
      options.push({
        id: "remove",
        label: "Remove this edge",
        hint: "Use this only when neither direction nor label can make the edge match the evidence.",
        correct: analysis.status === "incorrect",
        action: { type: "removeEdge", edgeId: edge.id },
      });
      options.push({
        id: "keep",
        label: "Keep it unchanged",
        hint: "Keeping an edge only helps when the edge was already correct.",
        correct: false,
        action: { type: "noChange" },
      });
      while (options.length < 3) {
        options.push({
          id: `noop-${options.length + 1}`,
          label: "No graph change",
          hint: "This option does not alter the shared graph.",
          correct: false,
          action: { type: "noChange" },
        });
      }
      choices.push({
        id: createId(store, "correctionChoice", "cc"),
        edgeId: edge.id,
        status: "open",
        issueType: analysis.status,
        prompt: `Correct edge "${nodeLabel(game, edge.source)}" ${edge.label} "${nodeLabel(game, edge.target)}".`,
        affectedNodeIds: [edge.source, edge.target],
        options: options.slice(0, 3),
      });
    });
  return choices;
}

function nodeLabel(game, nodeId) {
  return game.nodes.find((node) => node.id === nodeId)?.label || nodeId;
}

function setGamePhase(store, gameId, teacherId, phase) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  if (!VALID_PHASES.has(phase)) fail(400, "Unknown phase.");

  if (phase === PHASES.INITIAL && game.phase === PHASES.SETUP) {
    game.sharedEdges = deepClone(game.startingEdges);
  }

  game.phase = phase;

  if (phase === PHASES.COLLABORATIVE) {
    if (!game.players.length) fail(409, "Add at least one student before collaborative construction.");
    game.collaborativePuzzleProgress = collaborativePuzzleProgressFromSharedEdges(game, null);
    game.collaborativeConstructionHistory = [];
    constructionHistory.resetHistory(game);
    initRoundRobin(game, phase);
  }

  if (phase === PHASES.SCORING) {
    game.scoring.phase2 = scoreGameGraph(game, game.sharedEdges);
    initializeDiscussion(game, game.scoring.phase2, teacherId);
  }

  if (phase === PHASES.CORRECTIONS) {
    if (!game.scoring.phase2) game.scoring.phase2 = scoreGameGraph(game, game.sharedEdges);
    if (!game.correctionChoices.length) {
      game.correctionChoices = defaultCorrectionChoicesForScore(store, game, game.scoring.phase2);
    }
    if (!game.players.length) fail(409, "Add at least one student before corrections.");
    initRoundRobin(game, phase);
  }

  if (phase === PHASES.FINAL) {
    game.scoring.final = scoreGameGraph(game, game.sharedEdges);
    game.finalResults = buildFinalResults(store, game);
  }

  return getGameView(store, gameId, teacherId);
}

function affectedOwnerIds(game, affectedNodeIds) {
  const ownerIds = new Set();
  affectedNodeIds.forEach((nodeId) => {
    const node = game.nodes.find((candidate) => candidate.id === nodeId);
    if (node?.ownedByAllStudents) {
      game.players.forEach((playerId) => ownerIds.add(playerId));
      return;
    }
    (node?.ownerIds || []).forEach((ownerId) => {
      if (game.players.includes(ownerId)) ownerIds.add(ownerId);
    });
  });
  return [...ownerIds];
}

function affectedNodeIdsForOption(game, choice, option) {
  if (Array.isArray(option.action?.affectedNodeIds)) return option.action.affectedNodeIds;
  if (option.action?.edge) return [option.action.edge.source, option.action.edge.target];
  const edgeId = option.action?.edgeId || choice.edgeId;
  const edge = game.sharedEdges.find((candidate) => candidate.id === edgeId)
    || game.goldEdges.find((candidate) => candidate.id === edgeId);
  return edge ? [edge.source, edge.target] : (choice.affectedNodeIds || []);
}

function correctionChoiceById(game, choiceId) {
  const choice = game.correctionChoices.find((candidate) => candidate.id === choiceId);
  if (!choice) fail(404, "Correction choice not found.");
  return choice;
}

function optionById(choice, optionId) {
  const option = choice.options.find((candidate) => candidate.id === optionId);
  if (!option) fail(404, "Correction option not found.");
  return option;
}

function submitCorrection(store, gameId, userId, input = {}) {
  const game = requireGame(store, gameId);
  const user = ensureGameAccess(store, game, userId);
  if (user.role !== "student") fail(403, "Only students submit corrections.");
  if (game.phase !== PHASES.CORRECTIONS) fail(409, "Corrections are only open during the Corrections phase.");
  if (currentTurnUserId(game) !== userId) fail(409, "It is not your turn.");

  const choice = correctionChoiceById(game, input.choiceId);
  if (choice.status && choice.status !== "open") fail(409, "That correction choice is already resolved.");
  if (game.corrections.some((correction) => correction.choiceId === choice.id && correction.status === "pending")) {
    fail(409, "That correction is already waiting for approval.");
  }

  const option = optionById(choice, input.optionId);
  const affectedNodeIds = affectedNodeIdsForOption(game, choice, option);
  const requiredApprovals = affectedOwnerIds(game, affectedNodeIds);
  const approvals = requiredApprovals.includes(userId) ? [userId] : [];
  const hintUsed = Boolean(input.hintUsed);
  const correction = {
    id: createId(store, "correction", "corr"),
    choiceId: choice.id,
    edgeId: choice.edgeId || option.action?.edgeId || null,
    optionId: option.id,
    requestedBy: userId,
    affectedNodeIds,
    requiredApprovals,
    approvals,
    hintUsed,
    hintPenalty: 0,
    scoreAwarded: 0,
    status: "pending",
    createdAt: nowIso(),
    appliedAt: null,
  };
  game.corrections.push(correction);
  const participation = ensureParticipation(game, userId);
  participation.correctionsSubmitted += 1;
  if (hintUsed) participation.hintsUsed += 1;

  if (approvals.length === requiredApprovals.length) {
    applyCorrection(game, choice, option, correction);
    advanceTurn(game);
  }

  return getGameView(store, gameId, userId);
}

function approveCorrection(store, gameId, userId, correctionId) {
  const game = requireGame(store, gameId);
  const user = ensureGameAccess(store, game, userId);
  if (user.role !== "student") fail(403, "Only student owners approve corrections.");
  if (game.phase !== PHASES.CORRECTIONS) fail(409, "Correction approvals are only open during Corrections.");
  const correction = game.corrections.find((candidate) => candidate.id === correctionId);
  if (!correction) fail(404, "Correction not found.");
  if (correction.status !== "pending") return getGameView(store, gameId, userId);
  if (!correction.requiredApprovals.includes(userId)) fail(403, "You do not own an affected node for this correction.");
  if (!correction.approvals.includes(userId)) {
    correction.approvals.push(userId);
    ensureParticipation(game, userId).approvalsGiven += 1;
  }

  if (correction.approvals.length === correction.requiredApprovals.length) {
    const choice = correctionChoiceById(game, correction.choiceId);
    const option = optionById(choice, correction.optionId);
    applyCorrection(game, choice, option, correction);
    advanceTurn(game);
  }

  return getGameView(store, gameId, userId);
}

function applyCorrection(game, choice, option, correction) {
  applyCorrectionAction(game, option.action || { type: "noChange" });
  const baseScore = option.correct ? 10 : 0;
  correction.hintPenalty = correction.hintUsed ? Number(option.hintPenalty ?? 3) : 0;
  correction.scoreAwarded = Math.max(0, baseScore - correction.hintPenalty);
  correction.correct = Boolean(option.correct);
  correction.status = "applied";
  correction.appliedAt = nowIso();
  choice.status = "resolved";
  choice.resolvedByCorrectionId = correction.id;
  ensureParticipation(game, correction.requestedBy).correctionsApplied += 1;
}

function applyCorrectionAction(game, action) {
  if (action.type === "noChange") return;
  if (action.type === "removeEdge") {
    game.sharedEdges = game.sharedEdges.filter((edge) => edge.id !== action.edgeId);
    return;
  }
  if (action.type === "replaceEdge") {
    const nextEdge = deepClone({ ...action.edge, id: action.edgeId || action.edge?.id });
    const index = game.sharedEdges.findIndex((edge) => edge.id === nextEdge.id);
    if (index >= 0) {
      game.sharedEdges[index] = nextEdge;
    } else {
      game.sharedEdges.push(nextEdge);
    }
    return;
  }
  if (action.type === "addEdge") {
    const nextEdge = deepClone(action.edge);
    if (!game.sharedEdges.some((edge) => edge.id === nextEdge.id)) game.sharedEdges.push(nextEdge);
  }
}

function badgeHelpers(game) {
  const hasAnswerKey = Array.isArray(game.goldEdges) && game.goldEdges.length > 0;
  const configuredEvidence = game.puzzleData?.evidenceRequiredPieceIds;
  return {
    hasAnswerKey,
    evidenceEnabled: Array.isArray(game.puzzleData?.evidenceRequiredPieceIds)
      ? game.puzzleData.evidenceRequiredPieceIds.length > 0
      : game.puzzleData?.evidenceModelVersion === 1 || game.evidenceModelVersion === 1,
    requiresEvidence: slot => !Array.isArray(configuredEvidence) || configuredEvidence.includes(slot.pieceId) || configuredEvidence.includes(slot.relationPieceId),
    scoreEdges: (edges) => scoreGameGraph(game, edges),
    isCorrectEdge: (edge) => Boolean(edge && hasAnswerKey) && scoreGameGraph(game, [edge]).correctEdgeCount > 0,
    proposalEdges: (proposal) => graphEdgesFromChange(game, proposal.change),
    slotEdge: (slot) => edgeFromPuzzleProgressSlot(slot),
  };
}

function buildFinalResults(store, game) {
  const phase2 = game.scoring.phase2 || scoreGameGraph(game, game.startingEdges);
  const final = game.scoring.final || scoreGameGraph(game, game.sharedEdges);
  const hintPenalties = game.corrections.reduce((sum, correction) => sum + (correction.hintPenalty || 0), 0);
  const correctionPoints = game.corrections.reduce((sum, correction) => sum + (correction.scoreAwarded || 0), 0);
  const teamScore = Math.max(0, Math.round((phase2.f1 * 50) + (final.f1 * 100) + correctionPoints));
  const { awards, perPlayer } = computeBadges(game, badgeHelpers(game));
  const badges = Object.fromEntries(
    Object.entries(awards).map(([key, award]) => [
      key,
      {
        key: award.key,
        label: award.label,
        icon: award.icon,
        description: award.description,
        criteria: award.criteria,
        metric: award.metric,
        winners: award.winnerIds.map((userId) => publicUser(requireUser(store, userId))),
      },
    ]),
  );
  const individualParticipation = game.players.map((userId) => ({
    user: publicUser(requireUser(store, userId)),
    ...ensureParticipation(game, userId),
    badges: perPlayer[userId].badges,
    profile: perPlayer[userId].profile,
  }));

  return {
    phase2Accuracy: phase2,
    finalGraphAccuracy: final,
    hintPenalties,
    correctionPoints,
    teamScore,
    individualParticipation,
    badges,
  };
}

function addCorrectionChoice(store, gameId, teacherId, input = {}) {
  const game = requireGame(store, gameId);
  ensureTeacherForGame(store, game, teacherId);
  const edgeId = String(input.edgeId || "").trim();
  if (edgeId && !game.sharedEdges.some((edge) => edge.id === edgeId)) fail(400, "Unknown edge for correction choice.");
  const options = Array.isArray(input.options) ? input.options.slice(0, 3) : [];
  if (options.length !== 3) fail(400, "Correction choices require exactly three options.");
  const choice = {
    id: input.id || createId(store, "correctionChoice", "cc"),
    edgeId,
    status: "open",
    issueType: input.issueType || "manual",
    prompt: String(input.prompt || "Choose a correction.").trim(),
    affectedNodeIds: Array.isArray(input.affectedNodeIds) ? input.affectedNodeIds : [],
    options,
  };
  game.correctionChoices.push(choice);
  return deepClone(choice);
}

function seedSampleStore(store) {
  ensureStoreShape(store);
  if (store.metadata.sampleSeeded) return store;
  if (findUserByUsername(store, "teacher")) {
    store.metadata.sampleSeeded = true;
    return store;
  }

  const teacher = registerUser(store, { username: "teacher", password: "teacher123", role: "teacher" });
  const maya = registerUser(store, { username: "maya", password: "student123", role: "student" });
  const liam = registerUser(store, { username: "liam", password: "student123", role: "student" });
  const noah = registerUser(store, { username: "noah", password: "student123", role: "student" });
  const game = requireGame(store, createGame(store, teacher.id, { title: "Sample: River Cleanup Graph" }).id);
  game.joinCode = "RIVER7";
  joinGame(store, maya.id, game.joinCode);
  joinGame(store, liam.id, game.joinCode);
  joinGame(store, noah.id, game.joinCode);

  addSourceText(store, game.id, teacher.id, {
    title: "Factory Spill",
    body: "A factory spill leaked dye into the river after a storage tank cracked.",
    assignedUserIds: [maya.id],
  });
  addSourceText(store, game.id, teacher.id, {
    title: "Community Response",
    body: "Volunteers organized a cleanup and removed trash from the riverbank.",
    assignedUserIds: [liam.id],
  });
  addSourceText(store, game.id, teacher.id, {
    title: "Watershed Recovery",
    body: "Heavy rain increased runoff, while wetlands filtered water before it reached the river.",
    assignedUserIds: [noah.id],
  });

  [
    { id: "n-factory", label: "factory", ownerIds: [maya.id], type: "source" },
    { id: "n-spill", label: "spill", ownerIds: [maya.id], type: "event" },
    { id: "n-river", label: "river", ownerIds: [maya.id, liam.id, noah.id], type: "place" },
    { id: "n-fish", label: "fish", ownerIds: [liam.id], type: "organism" },
    { id: "n-volunteers", label: "volunteers", ownerIds: [liam.id], type: "actor" },
    { id: "n-cleanup", label: "cleanup", ownerIds: [liam.id], type: "event" },
    { id: "n-rain", label: "heavy rain", ownerIds: [noah.id], type: "event" },
    { id: "n-wetlands", label: "wetlands", ownerIds: [noah.id], type: "place" },
  ].forEach((node) => addGraphNode(store, game.id, teacher.id, node));

  [
    { id: "e-start-1", source: "n-factory", target: "n-spill", label: "causes" },
    { id: "e-start-2", source: "n-spill", target: "n-river", label: "protects" },
    { id: "e-start-3", source: "n-fish", target: "n-river", label: "supports" },
    { id: "e-start-4", source: "n-volunteers", target: "n-cleanup", label: "perform" },
    { id: "e-start-5", source: "n-rain", target: "n-river", label: "increases runoff" },
  ].forEach((edge) => addStartingEdge(store, game.id, teacher.id, edge));

  [
    { id: "e-gold-1", source: "n-factory", target: "n-spill", label: "causes" },
    { id: "e-gold-2", source: "n-spill", target: "n-river", label: "pollutes" },
    { id: "e-gold-3", source: "n-river", target: "n-fish", label: "supports" },
    { id: "e-gold-4", source: "n-volunteers", target: "n-cleanup", label: "perform" },
    { id: "e-gold-5", source: "n-cleanup", target: "n-river", label: "restores" },
    { id: "e-gold-6", source: "n-rain", target: "n-river", label: "increases runoff" },
    { id: "e-gold-7", source: "n-wetlands", target: "n-river", label: "filters" },
  ].forEach((edge) => addGoldEdge(store, game.id, teacher.id, edge));

  game.sharedEdges = deepClone(game.startingEdges);
  game.phase = PHASES.INITIAL;
  game.correctionChoices = [
    {
      id: "cc-spill-label",
      edgeId: "e-start-2",
      status: "open",
      issueType: "wrongly_labeled",
      prompt: "The spill-to-river edge has the wrong relationship label.",
      affectedNodeIds: ["n-spill", "n-river"],
      options: [
        {
          id: "pollutes",
          label: "Change label to pollutes",
          hint: "A spill adds dye to the water, so the relationship should describe harm.",
          correct: true,
          action: {
            type: "replaceEdge",
            edgeId: "e-start-2",
            edge: { id: "e-start-2", source: "n-spill", target: "n-river", label: "pollutes" },
          },
        },
        {
          id: "reverse",
          label: "Reverse the direction",
          hint: "Direction is already from event to affected place.",
          correct: false,
          action: {
            type: "replaceEdge",
            edgeId: "e-start-2",
            edge: { id: "e-start-2", source: "n-river", target: "n-spill", label: "protects" },
          },
        },
        {
          id: "remove",
          label: "Remove the edge",
          hint: "The two nodes are related, so removal would lose evidence.",
          correct: false,
          action: { type: "removeEdge", edgeId: "e-start-2" },
        },
      ],
    },
    {
      id: "cc-fish-direction",
      edgeId: "e-start-3",
      status: "open",
      issueType: "reversed",
      prompt: "The fish-and-river edge points in the wrong direction.",
      affectedNodeIds: ["n-fish", "n-river"],
      options: [
        {
          id: "reverse",
          label: "Reverse to river supports fish",
          hint: "The habitat supports the organism, not the other way around.",
          correct: true,
          action: {
            type: "replaceEdge",
            edgeId: "e-start-3",
            edge: { id: "e-start-3", source: "n-river", target: "n-fish", label: "supports" },
          },
        },
        {
          id: "relabel",
          label: "Keep direction and label it harms",
          hint: "A label change cannot fix the arrow direction.",
          correct: false,
          action: {
            type: "replaceEdge",
            edgeId: "e-start-3",
            edge: { id: "e-start-3", source: "n-fish", target: "n-river", label: "harms" },
          },
        },
        {
          id: "remove",
          label: "Remove the edge",
          hint: "The concepts are connected by the text.",
          correct: false,
          action: { type: "removeEdge", edgeId: "e-start-3" },
        },
      ],
    },
  ];
  store.metadata.sampleSeeded = true;
  store.metadata.sampleGameId = game.id;
  store.metadata.sampleJoinCode = game.joinCode;
  return store;
}

module.exports = {
  PHASES,
  addChatMessage,
  addCorrectionChoice,
  addGoldEdge,
  addGraphNode,
  addSourceText,
  addStartingEdge,
  approveCorrection,
  buildFinalResults,
  configureEvidenceRequirements,
  createAuthSession,
  createEmptyStore,
  createGame,
  deleteChatMessage,
  ensureStoreShape,
  executeNodeMove,
  submitConstructionTurn,
  executeProposal,
  getGameView,
  getPuzzleProgress,
  importGameData,
  joinGame,
  listGamesForUser,
  endGame,
  loginUser,
  logoutToken,
  publicUser,
  registerUser,
  requireGame,
  removePlayer,
  resetCollaborativeConstruction,
  undoCollaborativeConstruction,
  resetUserPassword,
  saveCollaborativePuzzleProgress,
  savePuzzleProgress,
  scoreProposal,
  scoreGraph,
  seedSampleStore,
  setGamePhase,
  submitCorrection,
  submitProposal,
  updateDiscussionFocus,
  userForToken,
};
