import http from "node:http";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { Server } from "socket.io";
import { io as createClient, type Socket } from "socket.io-client";
import { createApplication } from "./app.js";
import { engine, gameDataFromZip, projectRoot } from "./services/legacy-engine.js";
import { GameStore, JsonFileStoreRepository, loadInitialStore, MemoryStoreRepository } from "./services/store.js";
import { installGameSockets } from "./sockets/game.js";

function fixture() {
  const data = engine.createEmptyStore(); engine.seedSampleStore(data);
  return { data, store: new GameStore(data, new MemoryStoreRepository()) };
}

describe("Local JSON persistence", () => {
  it("migrates an older correction session and restores a submitted turn from disk", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "mosaic-corrections-"));
    try {
      const repository = new JsonFileStoreRepository(path.join(directory,"store.json"));
      const {data} = fixture();
      const game = data.games.find(g=>g.id===data.metadata.sampleGameId);
      engine.setGamePhase(data,game.id,game.teacherId,engine.PHASES.SCORING);
      game.phase = "corrections";
      game.turn = {phase:game.phase,order:game.players,index:1};
      await repository.save(data);
      const load = () => loadInitialStore(repository,engine,{} as Parameters<typeof loadInitialStore>[2],projectRoot);
      const migrated = await load();
      const view = engine.getGameView(migrated,game.id,game.players[1]);
      expect(view.currentTurnUserId).toBe(game.players[1]);
      const puzzleProgress = view.correctionBoard.progress;
      puzzleProgress.loosePieces[0].left = "222px";
      expect(()=>engine.submitConstructionTurn(migrated,game.id,game.players[1],{
        correctionTurn:true,puzzleProgress,constructionRevision:view.constructionRevision,
      })).toThrow(/one connection/);
      const {eventId:removeEventId} = puzzleProgress.placedEvents.pop();
      puzzleProgress.slots = puzzleProgress.slots.filter((s:any)=>!s.slotId.startsWith(removeEventId+":"));
      const accepted = engine.submitConstructionTurn(migrated,game.id,game.players[1],{
        removeEventId,
        correctionTurn:true,puzzleProgress,constructionRevision:view.constructionRevision,
      });
      await repository.save(migrated);
      const restored = engine.getGameView(await load(),game.id,game.players[2]);
      expect(restored.currentTurnUserId).toBe(game.players[2]);
      expect(restored.correctionBoard).toEqual(accepted.correctionBoard);
      expect(restored.correctionBoard.progress.loosePieces[0].left).toBe("222px");
      expect(restored.scoring).toEqual(view.scoring);
    } finally {
      await fs.rm(directory,{recursive:true,force:true});
    }
  });

  it("persists the latest store atomically without PostgreSQL", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "mosaic-json-store-"));
    try {
      const repository = new JsonFileStoreRepository(path.join(directory, "game_store.json"));
      const data = engine.createEmptyStore();
      engine.seedSampleStore(data);
      data.metadata.rev = 1;
      const firstSave = repository.save(data);
      data.metadata.rev = 2;
      const secondSave = repository.save(data);
      await Promise.all([firstSave, secondSave]);
      expect((await repository.load())?.metadata.rev).toBe(2);
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});

describe("Express compatibility API", () => {
  it("requires authentication and preserves phase-specific gold graph privacy", async () => {
    const { data, store } = fixture();
    const app = createApplication({ engine, gameDataFromZip, store, frontendOrigin: "http://localhost:5173", projectRoot });
    await request(app).get(`/api/games/${data.metadata.sampleGameId}`).expect(401);
    const studentLogin = await request(app).post("/api/login").send({ username: "maya", password: "student123" }).expect(200);
    const teacherLogin = await request(app).post("/api/login").send({ username: "teacher", password: "teacher123" }).expect(200);
    const student = await request(app).get(`/api/games/${data.metadata.sampleGameId}`).set("Authorization", `Bearer ${studentLogin.body.token}`).expect(200);
    const teacher = await request(app).get(`/api/games/${data.metadata.sampleGameId}`).set("Authorization", `Bearer ${teacherLogin.body.token}`).expect(200);
    expect(student.body.game.goldEdges).toEqual([]);
    expect(teacher.body.game.goldEdges.length).toBeGreaterThan(0);
  });

  it("returns a client error for invalid request bodies", async () => {
    const { store } = fixture();
    const app = createApplication({ engine, gameDataFromZip, store, frontendOrigin: "http://localhost:5173", projectRoot });
    const response = await request(app).post("/api/login").send({ username: "x", password: "short" }).expect(400);
    expect(response.body.error).toMatch(/username|password/i);
  });
});

describe("Socket.IO collaboration", () => {
  const clients: Socket[] = [];
  let server: http.Server | undefined;
  afterEach(async () => {
    clients.forEach((client) => client.close()); clients.length = 0;
    if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  });

  it("notifies a second player and recovers both endpoints after one story turn", async () => {
    const { data, store } = fixture();
    const game = data.games.find(g => g.id === data.metadata.sampleGameId);
    game.argumentModelVersion = 2;
    engine.importGameData(data, game.id, game.teacherId, {
      story: "Ana picks apples.",
      events: [{ id: "pick", trigger: "picks", agent: ["Ana"], patient: ["apples"], order: 0, scene_index: 0 }],
    });
    engine.setGamePhase(data, game.id, game.teacherId, engine.PHASES.INITIAL);
    engine.setGamePhase(data, game.id, game.teacherId, engine.PHASES.COLLABORATIVE);
    const [actor, observer] = game.turn.order.map((id: string) => engine.createAuthSession(data, id).token);
    server = http.createServer();
    const io = new Server(server);
    server.on("request", createApplication({ engine, gameDataFromZip, store, frontendOrigin: "*", projectRoot, io }));
    installGameSockets(io, engine, store);
    await new Promise<void>(resolve => server!.listen(0, "127.0.0.1", resolve));
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("Missing test address");
      const client = createClient(`http://127.0.0.1:${address.port}`, { auth: { token: observer }, transports: ["websocket"] });
      clients.push(client);
      const joined = await client.timeout(2000).emitWithAck("game:join", { gameId: game.id });
      expect(joined.ok).toBe(true);
      const notified = new Promise(resolve => client.once("game:changed", resolve));
      const slots = game.puzzleData.semanticArguments.map((piece: any) => ({
        slotId: piece.occurrences[0].id, pieceId: piece.id, mode: "connected",
      }));
      const loosePieces = slots.map(({pieceId}: any, i: number) => ({ pieceId, left: i*500+"px", top: "80px" }));
      const puzzleProgress = { pendingLinks: [], slots, loosePieces, placedEvents: [{eventId:"pick"}] };
      const revision = game.constructionRevision;
      await request(server).post(`/api/games/${game.id}/construction/submit`)
        .set("Authorization", `Bearer ${actor}`).send({ constructionRevision: revision, puzzleProgress }).expect(200);
      expect(await notified).toMatchObject({ gameId: game.id, reason: "submitConstructionTurn" });
      const recovered = await client.timeout(2000).emitWithAck("graph:recover", { gameId: game.id });
      expect(recovered.revision).toBe(revision + 1);
      expect(recovered.data.collaborativePuzzleProgress).toMatchObject({ slots, loosePieces, pendingLinks: [] });
      expect(recovered.data.sharedEdges).toHaveLength(2);
      engine.setGamePhase(data, game.id, game.teacherId, engine.PHASES.SCORING);
      const result = await client.timeout(2000).emitWithAck("graph:recover", { gameId: game.id });
      expect(result.data.scoring.phase2.connections).toMatchObject([{eventId:"pick", correct:true, endpoints:[true,true]}]);
      expect(result.data.goldEdges).toEqual([]);
      expect(JSON.stringify(result.data)).not.toMatch(/analysisIndexes|edgeAnalyses|expected|goldEdgeId|collaborativeReview/);
      expect(result.data.scoring.phase2).not.toHaveProperty("missingEdges");
      expect(result.data.puzzleData).not.toHaveProperty("semanticArguments");
      const recover = async () => (await client.timeout(2000).emitWithAck("graph:recover", { gameId:game.id })).data;
      const get = async () => (await request(server).get(`/api/games/${game.id}`)
        .set("Authorization", `Bearer ${observer}`).expect(200)).body.game;
      engine.setGamePhase(data, game.id, game.teacherId, engine.PHASES.FINAL);
      const final = await get();
      expect(final.finalReview.connections).toMatchObject([{eventId:"pick",correct:true,missing:false}]);
      expect((await recover()).finalReview).toEqual(final.finalReview);
      for (const phase of [engine.PHASES.CORRECTIONS,engine.PHASES.COLLABORATIVE]) {
        engine.setGamePhase(data, game.id, game.teacherId, phase);
        for (const view of [await get(),await recover()]) {
          expect(view).not.toHaveProperty("finalReview");
          expect(view.finalResults).toBeNull();
          expect(view.goldEdges).toEqual([]);
          expect(JSON.stringify(view.scoring)).not.toMatch(/missingEdges|expected|edgeAnalyses/);
        }
      }
    } finally {
      await new Promise<void>(resolve => io.close(() => resolve()));
    }
  });

  it("authenticates three players, applies one authoritative move, rejects a stale revision, and recovers", async () => {
    const { data, store } = fixture();
    server = http.createServer();
    const socketServer = new Server(server);
    server.on("request", createApplication({ engine, gameDataFromZip, store, frontendOrigin: "*", projectRoot, io: socketServer }));
    installGameSockets(socketServer, engine, store);
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const address = server.address(); if (!address || typeof address === "string") throw new Error("Missing test address");
    const gameId = data.metadata.sampleGameId;
    const tokens = ["maya", "liam", "noah"].map((username) => engine.createAuthSession(data, data.users.find((user: any) => user.username === username).id).token);
    for (const token of tokens) {
      const client = createClient(`http://127.0.0.1:${address.port}`, { auth: { token }, transports: ["websocket"] }); clients.push(client);
      await new Promise<void>((resolve, reject) => { client.once("connect", resolve); client.once("connect_error", reject); });
      const joined: any = await new Promise((resolve) => client.emit("game:join", { gameId }, resolve));
      expect(joined.ok).toBe(true);
    }
    const teacherId = data.games.find((game: any) => game.id === gameId).teacherId;
    engine.setGamePhase(data, gameId, teacherId, engine.PHASES.INITIAL);
    engine.setGamePhase(data, gameId, teacherId, engine.PHASES.COLLABORATIVE);
    const authoritative = engine.getGameView(data, gameId, data.games.find((game: any) => game.id === gameId).players[0]);
    const [source, target] = authoritative.nodes.slice(0, 2).map((node: any) => node.id);
    const updated: any = await new Promise((resolve) => clients[0].emit("graph:update", {
      gameId,
      expectedRevision: authoritative.constructionRevision,
      move: { source, target, label: "test relation", origin: "board" },
    }, resolve));
    expect(updated.ok).toBe(true);
    expect(updated.revision).toBe(authoritative.constructionRevision + 1);
    const stale: any = await new Promise((resolve) => clients[1].emit("graph:update", {
      gameId,
      expectedRevision: authoritative.constructionRevision,
      move: { source, target, label: "stale relation", origin: "board" },
    }, resolve));
    expect(stale.ok).toBe(false);
    expect(stale.error).toMatch(/revision conflict/i);
    const recovered: any = await new Promise((resolve) => clients[2].emit("graph:recover", { gameId }, resolve));
    expect(recovered.ok).toBe(true);
    expect(recovered.data.id).toBe(gameId);
    expect(recovered.data.players.length).toBeGreaterThanOrEqual(3);
    expect(recovered.revision).toBe(updated.revision);
    expect(recovered.data.sharedEdges.some((edge: any) => edge.label === "test relation")).toBe(true);
    engine.setGamePhase(data, gameId, teacherId, engine.PHASES.SCORING);
    const teacherToken = engine.createAuthSession(data, teacherId).token;
    const recover = async () => (await clients[2].timeout(2000).emitWithAck("graph:recover",{gameId})).data;
    const initial = await recover();
    expect(initial.discussion.focusEventId).toBe("");
    const connectionIndex = initial.scoring.phase2.connections.findIndex((c:any)=>c.focusIds.includes("n-fish"));
    expect(connectionIndex).toBeGreaterThanOrEqual(0);
    const observerUpdate = new Promise(resolve => clients[2].once("game:changed",resolve));
    const leaderUserId = data.users.find((u:any) => u.username === "liam").id;
    await request(server).post(`/api/games/${gameId}/discussion`).set("Authorization", `Bearer ${teacherToken}`)
      .send({leaderUserId, focusEventId:"n-fish", connectionIndex}).expect(200);
    expect(await observerUpdate).toMatchObject({gameId,reason:"updateDiscussionFocus"});
    const result = await clients[2].timeout(2000).emitWithAck("graph:recover",{gameId});
    expect(result.data.discussion).toMatchObject({leaderUserId,focusEventId:"n-fish",connectionIndex});
    const refreshed = await request(server).get(`/api/games/${gameId}`).set("Authorization", `Bearer ${tokens[2]}`).expect(200);
    expect(refreshed.body.game.discussion).toEqual(result.data.discussion);
    await request(server).post(`/api/games/${gameId}/discussion`).set("Authorization", `Bearer ${tokens[2]}`)
      .send({focusEventId:""}).expect(403);
    const ended = new Promise(resolve => clients[2].once("game:changed",resolve));
    await request(server).post(`/api/games/${gameId}/discussion`).set("Authorization", `Bearer ${tokens[1]}`)
      .send({focusEventId:""}).expect(200);
    expect(await ended).toMatchObject({gameId,reason:"updateDiscussionFocus"});
    const cleared = await recover();
    expect(cleared.discussion).toMatchObject({leaderUserId,focusEventId:""});
    expect(cleared.discussion).not.toHaveProperty("connectionIndex");
    expect(result.data.correctionChoices).toEqual([]);
    expect(result.data.scoring.phase2).not.toHaveProperty("edgeAnalyses");
    const teacherReview = engine.setGamePhase(data,gameId,teacherId,engine.PHASES.CORRECTIONS);
    expect(teacherReview.scoring.phase2.missingEdges.length).toBeGreaterThan(0);
    const httpView = await request(server).get(`/api/games/${gameId}`).set("Authorization", `Bearer ${tokens[2]}`).expect(200);
    for (const view of [httpView.body.game,await recover()]) {
      expect(view.phase).toBe("corrections");
      expect(view.scoring.phase2).toEqual(initial.scoring.phase2);
      expect(view.goldEdges).toEqual([]);
      expect(view.currentTurnUserId).toBe(teacherReview.currentTurnUserId);
      expect(view.correctionChoices).toEqual([]);
      expect(view.correctionBoard.progress).toEqual(teacherReview.correctionBoard.progress);
      expect(view.correctionBoard.puzzleData.events.length).toBeGreaterThan(0);
      expect(JSON.stringify(view)).not.toMatch(/analysisIndexes|collaborativeReview|edgeAnalyses|expected|goldEdgeId|missingEdge/);
    }
    await new Promise<void>((resolve) => socketServer.close(() => resolve()));
  });
});
