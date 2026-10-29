import type { Server, Socket } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@mosaic/shared" with { "resolution-mode": "import" };
import type { LegacyEngine } from "../types/legacy.js";
import type { GameStore } from "../services/store.js";
import { z } from "zod";

type GameServer = Server<ClientToServerEvents, ServerToClientEvents>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents> & { data: { user?: any; token?: string } };

export function installGameSockets(io: GameServer, engine: LegacyEngine, store: GameStore) {
  const gameIdInput = z.object({ gameId: z.string().trim().min(1).max(100) });
  const graphUpdateInput = gameIdInput.extend({
    expectedRevision: z.number().int().nonnegative(),
    move: z.object({
      source: z.string().trim().min(1).max(200),
      target: z.string().trim().min(1).max(200),
      label: z.string().trim().min(1).max(200),
      origin: z.enum(["board", "proposal"]).optional(),
      puzzleProgress: z.unknown().optional(),
    }).strict(),
  }).strict();
  const presence = new Map<string, Map<string, number>>();
  const emitPresence = (gameId: string) => io.to(`game:${gameId}`).emit("presence:update", { gameId, userIds: [...(presence.get(gameId)?.keys() || [])] });

  io.use((socket: GameSocket, next) => {
    const header = socket.handshake.headers.authorization || "";
    const token = String(socket.handshake.auth?.token || header.match(/^Bearer\s+(.+)$/i)?.[1] || "");
    const user = engine.userForToken(store.data, token);
    if (!user) return next(new Error("Authentication required."));
    socket.data.user = user;
    socket.data.token = token;
    next();
  });

  io.on("connection", (socket: GameSocket) => {
    const joined = new Set<string>();
    const actor = () => {
      const user = engine.userForToken(store.data, socket.data.token || "");
      if (!user) throw new Error("Authentication required.");
      return user;
    };
    socket.on("game:join", (payload, ack) => {
      try {
        const { gameId } = gameIdInput.parse(payload);
        engine.getGameView(store.data, gameId, actor().id);
        socket.join(`game:${gameId}`); joined.add(gameId);
        const users = presence.get(gameId) || new Map<string, number>();
        users.set(socket.data.user.id, (users.get(socket.data.user.id) || 0) + 1); presence.set(gameId, users); emitPresence(gameId);
        ack({ ok: true, revision: Number(store.data.metadata?.rev || 0) });
      } catch (error: any) { ack({ ok: false, error: error.message }); }
    });
    socket.on("game:leave", (payload) => {
      const parsed = gameIdInput.safeParse(payload);
      if (!parsed.success || !joined.has(parsed.data.gameId)) return;
      const { gameId } = parsed.data;
      socket.leave(`game:${gameId}`); joined.delete(gameId); removePresence(gameId);
    });
    socket.on("graph:recover", (payload, ack) => {
      try { const { gameId } = gameIdInput.parse(payload); const game = engine.getGameView(store.data, gameId, actor().id); ack({ ok: true, data: game, revision: Number(game.constructionRevision || 0) }); }
      catch (error: any) { ack({ ok: false, error: error.message }); }
    });
    socket.on("graph:update", async (payload, ack) => {
      try {
        const { gameId, expectedRevision, move } = graphUpdateInput.parse(payload);
        if (!joined.has(gameId)) return ack({ ok: false, error: "Join the game room before editing its graph." });
        const before = engine.getGameView(store.data, gameId, actor().id);
        if (Number(before.constructionRevision || 0) !== expectedRevision) return ack({ ok: false, error: "Graph revision conflict. Recover current state before retrying.", revision: before.constructionRevision });
        const game = engine.executeNodeMove(store.data, gameId, actor().id, move);
        await store.persist();
        // Never publish an actor projection (private progress, teacher-only fields,
        // or unpublished evidence). Acknowledgements/recovery remain actor-specific.
        const shared = { id: game.id, phase: game.phase, constructionRevision: game.constructionRevision,
          sharedEdges: game.sharedEdges, collaborativePuzzleProgress: game.collaborativePuzzleProgress,
          currentTurnUserId: game.currentTurnUserId };
        io.to(`game:${gameId}`).emit("graph:state", { gameId, revision: Number(game.constructionRevision || 0), game: shared });
        ack({ ok: true, data: game, revision: Number(game.constructionRevision || 0) });
      } catch (error: any) { ack({ ok: false, error: error.message }); }
    });
    socket.on("disconnect", () => joined.forEach(removePresence));

    function removePresence(gameId: string) {
      const users = presence.get(gameId); if (!users) return;
      const count = (users.get(socket.data.user.id) || 1) - 1;
      if (count > 0) users.set(socket.data.user.id, count); else users.delete(socket.data.user.id);
      if (!users.size) presence.delete(gameId); emitPresence(gameId);
    }
  });
}
