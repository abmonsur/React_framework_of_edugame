import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@mosaic/shared";
export function connectRealtime(token: string): Socket<ServerToClientEvents, ClientToServerEvents> {
  return io({ auth: { token }, transports: ["websocket", "polling"], reconnection: true });
}

export const LEGACY_REALTIME_EVENT = "mosaic:game-changed";
