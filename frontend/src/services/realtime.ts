import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@mosaic/shared";
export type RealtimeStatus = "offline" | "connecting" | "connected" | "recovering" | "error";
export function connectRealtime(token: string): Socket<ServerToClientEvents, ClientToServerEvents> {
  return io({ auth: { token }, autoConnect: false, transports: ["websocket", "polling"], reconnection: true });
}
export function createRealtimeSession(token: string, callbacks: {
  changed(gameId: string): void; status(value: RealtimeStatus, error?: string): void;
}) {
  const socket = connectRealtime(token);
  let gameId = ""; let generation = 0; let disposed = false;
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  const changed = (payload: { gameId: string }) => {
    if (disposed || payload.gameId !== gameId || scheduled) return;
    scheduled = setTimeout(() => { scheduled = undefined; if (!disposed && gameId === payload.gameId) callbacks.changed(gameId); }, 100);
  };
  const join = async () => {
    const selected = gameId; const version = ++generation;
    if (!selected || !socket.connected || disposed) return;
    callbacks.status("recovering");
    try {
      const joined = await socket.timeout(5000).emitWithAck("game:join", { gameId: selected });
      if (disposed || version !== generation) return;
      if (!joined.ok) throw new Error(joined.error || "Could not join game room.");
      const recovered = await socket.timeout(5000).emitWithAck("graph:recover", { gameId: selected });
      if (disposed || version !== generation) return;
      if (!recovered.ok) throw new Error(recovered.error || "Could not recover game state.");
      // Do not apply a room-wide actor projection or replace local drafts.
      // Reconcile through the caller's REST view and existing preservation guard.
      changed({ gameId: selected }); callbacks.status("connected");
    } catch (error) {
      if (!disposed && version === generation) callbacks.status("error", error instanceof Error ? error.message : "Realtime recovery failed.");
    }
  };
  const connected = () => { callbacks.status("connected"); void join(); };
  const disconnected = () => { ++generation; if (!disposed) callbacks.status("offline"); };
  const failed = (error: Error) => callbacks.status("error", error.message);
  socket.on("connect", connected); socket.on("disconnect", disconnected); socket.on("connect_error", failed);
  socket.on("game:changed", changed); socket.on("phase:changed", changed); socket.on("graph:state", changed);
  callbacks.status("connecting"); socket.connect();
  return {
    selectGame(next: string) {
      if (next === gameId) return;
      ++generation;
      if (gameId && socket.connected) socket.emit("game:leave", { gameId });
      gameId = next; void join();
    },
    dispose() {
      disposed = true; ++generation; clearTimeout(scheduled);
      socket.off("connect", connected); socket.off("disconnect", disconnected); socket.off("connect_error", failed);
      socket.off("game:changed", changed); socket.off("phase:changed", changed); socket.off("graph:state", changed);
      socket.disconnect();
    },
  };
}
