import { Router, raw } from "express";
import { z } from "zod";
import type { Server } from "socket.io";
import { authenticate, type AuthenticatedRequest } from "../middleware/auth.js";
import type { LegacyEngine } from "../types/legacy.js";
import type { GameStore } from "../services/store.js";

type Dependencies = {
  engine: LegacyEngine;
  gameDataFromZip(buffer: Buffer, options?: { title?: string }): unknown;
  store: GameStore;
  io?: Server;
};

const credentials = z.object({ username: z.string().trim().min(2).max(50), password: z.string().min(8).max(200) });

export function createApiRouter({ engine, gameDataFromZip, store, io }: Dependencies) {
  const router = Router();
  const notify = (gameId: string | string[], reason: string) => io?.to(`game:${String(gameId)}`).emit("game:changed", {
    gameId: String(gameId), revision: Number(store.data.metadata?.rev || 0), reason,
  });
  const save = async (gameId?: string | string[], reason = "updated") => { await store.persist(); if (gameId) notify(gameId, reason); };
  const auth = authenticate(engine, store);
  const current = (request: AuthenticatedRequest) => request.auth!.user;

  router.get("/sample", (_request, response) => response.json({
    joinCode: store.data.metadata.sampleJoinCode || "RIVER7",
    credentials: { teacher: { username: "teacher", password: "teacher123" }, students: ["maya", "liam", "noah"].map((username) => ({ username, password: "student123" })) },
  }));

  router.post("/register", async (request, response) => {
    const input = credentials.extend({ role: z.enum(["teacher", "student"]) }).parse(request.body);
    const user = engine.registerUser(store.data, input);
    const { token } = engine.createAuthSession(store.data, user.id);
    await save();
    response.status(201).json({ user, token });
  });
  router.post("/login", async (request, response) => {
    const result = engine.loginUser(store.data, credentials.parse(request.body));
    await save();
    response.json(result);
  });

  router.use(auth);
  // Actor-specific game views must never be reused by another tab's session.
  // sessionStorage isolates tokens, but the browser HTTP cache is shared.
  router.use((_request, response, next) => {
    response.set("Cache-Control", "private, no-store");
    response.vary("Authorization");
    next();
  });
  router.post("/logout", async (request: AuthenticatedRequest, response) => {
    engine.logoutToken(store.data, request.auth!.token); await save(); response.json({ ok: true });
  });
  router.get("/me", (request: AuthenticatedRequest, response) => response.json({ user: engine.publicUser(current(request)) }));
  router.get("/games", (request: AuthenticatedRequest, response) => response.json({ games: engine.listGamesForUser(store.data, current(request).id) }));
  router.post("/games", async (request: AuthenticatedRequest, response) => {
    const game = engine.createGame(store.data, current(request).id, request.body); await save(game.id, "game-created"); response.status(201).json({ game });
  });
  router.post("/games/join", async (request: AuthenticatedRequest, response) => {
    const game = engine.joinGame(store.data, current(request).id, request.body.joinCode); await save(game.id, "player-joined"); response.json({ game });
  });
  router.post("/games/:gameId/end", async (request: AuthenticatedRequest, response) => {
    const game = engine.endGame(store.data, current(request).id, request.params.gameId); await save(request.params.gameId, "game-ended"); response.json({ game });
  });
  router.get("/games/:gameId", (request: AuthenticatedRequest, response) => {
    response.json({ game: engine.getGameView(store.data, request.params.gameId, current(request).id) });
  });
  router.get("/games/:gameId/puzzle-progress", (request: AuthenticatedRequest, response) => response.json({ progress: engine.getPuzzleProgress(store.data, request.params.gameId, current(request).id) }));
  router.post("/games/:gameId/puzzle-progress", async (request: AuthenticatedRequest, response) => {
    const progress = engine.savePuzzleProgress(store.data, request.params.gameId, current(request).id, request.body); await save(request.params.gameId, "private-progress"); response.json({ progress });
  });
  router.post("/games/:gameId/collaborative-puzzle-progress", async (request: AuthenticatedRequest, response) => {
    const progress = engine.saveCollaborativePuzzleProgress(store.data, request.params.gameId, current(request).id, request.body); await save(request.params.gameId, "graph-updated"); response.json({ progress });
  });
  router.post("/games/:gameId/import-zip", raw({ type: ["application/zip", "application/octet-stream"], limit: "100mb" }), async (request: AuthenticatedRequest, response) => {
    if (!Buffer.isBuffer(request.body)) { const error: any = new Error("A ZIP request body is required."); error.status = 400; throw error; }
    const data = gameDataFromZip(request.body, { title: String(request.query.title || "") });
    const result = engine.importGameData(store.data, request.params.gameId, current(request).id, data); await save(request.params.gameId, "puzzle-imported"); response.json(result);
  });

  const create = (path: string, method: string, resultKey: string, status = 201) => router.post(path, async (request: AuthenticatedRequest, response) => {
    const result = engine[method](store.data, request.params.gameId, current(request).id, request.body);
    await save(request.params.gameId, method);
    response.status(status).json({ [resultKey]: result, game: engine.getGameView(store.data, request.params.gameId, current(request).id) });
  });
  create("/games/:gameId/texts", "addSourceText", "text");
  create("/games/:gameId/nodes", "addGraphNode", "node");
  create("/games/:gameId/edges/start", "addStartingEdge", "edge");
  create("/games/:gameId/edges/gold", "addGoldEdge", "edge");
  create("/games/:gameId/proposals", "submitProposal", "proposal");
  create("/games/:gameId/chat", "addChatMessage", "chat");
  create("/games/:gameId/correction-choices", "addCorrectionChoice", "choice");

  router.post("/games/:gameId/phase", async (request: AuthenticatedRequest, response) => {
    const game = engine.setGamePhase(store.data, request.params.gameId, current(request).id, request.body.phase); await save(request.params.gameId, "phase-changed");
    io?.to(`game:${String(request.params.gameId)}`).emit("phase:changed", { gameId: String(request.params.gameId), phase: game.phase, revision: Number(store.data.metadata.rev || 0) });
    response.json({ game });
  });
  router.delete("/games/:gameId/players/:playerId", async (request: AuthenticatedRequest, response) => {
    const game = engine.removePlayer(store.data, request.params.gameId, current(request).id, request.params.playerId); await save(request.params.gameId, "player-removed"); response.json({ game });
  });
  router.post("/games/:gameId/proposals/:proposalId/execute", async (request: AuthenticatedRequest, response) => {
    const game = engine.executeProposal(store.data, request.params.gameId, current(request).id, request.params.proposalId); await save(request.params.gameId, "proposal-executed"); response.json({ game });
  });
  router.post("/games/:gameId/proposals/:proposalId/score", async (request: AuthenticatedRequest, response) => {
    const game = engine.scoreProposal(store.data, request.params.gameId, current(request).id, request.params.proposalId); await save(request.params.gameId, "proposal-scored"); response.json({ game });
  });
  for (const [path, method] of [["moves", "executeNodeMove"], ["construction/submit", "submitConstructionTurn"], ["discussion", "updateDiscussionFocus"], ["corrections", "submitCorrection"]] as const) {
    router.post(`/games/:gameId/${path}`, async (request: AuthenticatedRequest, response) => {
      const game = engine[method](store.data, request.params.gameId, current(request).id, request.body); await save(request.params.gameId, method); response.json({ game });
    });
  }
  router.post("/games/:gameId/construction/reset", async (request: AuthenticatedRequest, response) => {
    const user = current(request); const game = user.role === "teacher" ? engine.resetCollaborativeConstruction(store.data, request.params.gameId, user.id) : engine.undoCollaborativeConstruction(store.data, request.params.gameId, user.id);
    await save(request.params.gameId, "construction-reset"); response.json({ game });
  });
  router.delete("/games/:gameId/chat/:chatId", async (request: AuthenticatedRequest, response) => {
    const result = engine.deleteChatMessage(store.data, request.params.gameId, current(request).id, request.params.chatId); await save(request.params.gameId, "chat-deleted"); response.json(result);
  });
  router.post("/games/:gameId/corrections/:correctionId/approve", async (request: AuthenticatedRequest, response) => {
    const game = engine.approveCorrection(store.data, request.params.gameId, current(request).id, request.params.correctionId); await save(request.params.gameId, "correction-approved"); response.json({ game });
  });
  return router;
}
