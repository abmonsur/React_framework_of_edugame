import type { ApiResult, AuthResult, Credentials, GameResult, GameSummary, PublicUser, Registration, RequestOptions } from "../types/contracts";

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly payload: unknown) {
    super(message); this.name = "ApiError";
  }
}
export class ApiClient {
  private readonly reads = new Set<AbortController>();
  constructor(private readonly session: {
    token(): string; expired(): void; pending(delta: number): void; error(message: string): void;
  }) {}
  abortReads() { this.reads.forEach(controller => controller.abort()); this.reads.clear(); }
  async request<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
    if (!path.startsWith("/api/")) throw new Error("API requests must use a same-origin /api/ path.");
    const token = options.token ?? this.session.token();
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (options.signal?.aborted) abort();
    options.signal?.addEventListener("abort", abort, { once: true });
    const method = options.method || "GET";
    if (method === "GET") this.reads.add(controller);
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; abort(); }, 20_000);
    this.session.pending(1);
    try {
      const headers = new Headers(options.headers);
      if (token) headers.set("Authorization", `Bearer ${token}`);
      if (options.ifNoneMatch) headers.set("If-None-Match", options.ifNoneMatch);
      if (options.rawBody !== undefined && options.contentType) headers.set("Content-Type", options.contentType);
      if (options.body !== undefined) headers.set("Content-Type", "application/json");
      const response = await fetch(path, {
        method, headers, signal: controller.signal,
        body: options.rawBody !== undefined ? options.rawBody : options.body === undefined ? undefined : JSON.stringify(options.body),
      });
      const etag = response.headers.get("etag") || "";
      if (response.status === 304) return { data: { notModified: true } as T, etag, notModified: true };
      const text = await response.text();
      let payload: unknown = {};
      try { payload = text ? JSON.parse(text) : {}; }
      catch { throw new ApiError("The API returned an invalid JSON response.", response.status, null); }
      if (!response.ok) {
        const authEndpoint = ["/api/login", "/api/register", "/api/logout"].includes(path);
        if (response.status === 401 && token && token === this.session.token() && !authEndpoint) this.session.expired();
        const message = typeof payload === "object" && payload !== null && "error" in payload ? String(payload.error) : `HTTP ${response.status}`;
        throw new ApiError(message, response.status, payload);
      }
      return { data: payload as T, etag, notModified: false };
    } catch (error) {
      if (timedOut) {
        const failure = new ApiError("The API request timed out. Please try again.", 408, null);
        this.session.error(failure.message);
        throw failure;
      }
      if (!(error instanceof DOMException && error.name === "AbortError")) this.session.error(error instanceof Error ? error.message : "API request failed.");
      throw error;
    } finally {
      window.clearTimeout(timeout); options.signal?.removeEventListener("abort", abort);
      this.reads.delete(controller); this.session.pending(-1);
    }
  }
}
export function createApiServices(client: ApiClient) {
  const data = async <T,>(path: string, options?: RequestOptions) => (await client.request<T>(path, options)).data;
  return {
    auth: {
      login: (body: Credentials, signal?: AbortSignal) => data<AuthResult>("/api/login", { method: "POST", body, signal }),
      register: (body: Registration, signal?: AbortSignal) => data<AuthResult>("/api/register", { method: "POST", body, signal }),
      me: (signal?: AbortSignal) => data<{ user: PublicUser }>("/api/me", { signal }),
      logout: () => data<{ ok: boolean }>("/api/logout", { method: "POST" }),
    },
    games: {
      list: (signal?: AbortSignal) => data<{ games: GameSummary[] }>("/api/games", { signal }),
      get: (id: string, options?: RequestOptions) => client.request<GameResult>(`/api/games/${encodeURIComponent(id)}`, options),
      create: (title: string) => data<GameResult>("/api/games", { method: "POST", body: { title, argumentModelVersion: 2 } }),
      join: (joinCode: string) => data<GameResult>("/api/games/join", { method: "POST", body: { joinCode } }),
      savePuzzle: (id: string, progress: import("../types/contracts").PuzzleProgress) => data<{ progress: import("../types/contracts").PuzzleProgress }>(`/api/games/${encodeURIComponent(id)}/puzzle-progress`, { method: "POST", body: { progress } }),
      phase: (id: string, phase: import("../types/contracts").GamePhase) => data<GameResult>(`/api/games/${encodeURIComponent(id)}/phase`, { method: "POST", body: { phase } }),
      removePlayer: (id: string, playerId: string) => data<GameResult>(`/api/games/${encodeURIComponent(id)}/players/${encodeURIComponent(playerId)}`, { method: "DELETE" }),
      end: (id: string) => data<GameResult>(`/api/games/${encodeURIComponent(id)}/end`, { method: "POST" }),
      importZip: (id: string, file: ArrayBuffer, title: string) => data<unknown>(`/api/games/${encodeURIComponent(id)}/import-zip?title=${encodeURIComponent(title)}`, { method: "POST", rawBody: file, contentType: "application/zip" }),
      evidenceRequirements: (id: string, pieceIds: string[]) => data<GameResult>(`/api/games/${encodeURIComponent(id)}/evidence-requirements`, { method: "POST", body: { pieceIds } }),
    },
  };
}
