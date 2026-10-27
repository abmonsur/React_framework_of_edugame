import type { NextFunction, Request, Response } from "express";
import type { LegacyEngine } from "../types/legacy.js";
import type { GameStore } from "../services/store.js";

export type AuthenticatedRequest = Request & { auth?: { user: any; token: string } };
export function bearerToken(request: Request) {
  return request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1] || "";
}
export function authenticate(engine: LegacyEngine, store: GameStore) {
  return (request: AuthenticatedRequest, response: Response, next: NextFunction) => {
    const token = bearerToken(request);
    const user = engine.userForToken(store.data, token);
    if (!user) return response.status(401).json({ error: "Authentication required." });
    request.auth = { user, token };
    next();
  };
}
