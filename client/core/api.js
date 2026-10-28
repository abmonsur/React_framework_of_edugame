import { safeStorageSet, safeStorageRemove } from "./storage.js";

export function createApiClient({ state, setStatus, handleSessionExpired }) {
  function apiUrl(path) {
    return `${state.apiBase || ""}${path}`;
  }

  async function api(path, options = {}) {
    // The React host owns one transport. Standalone legacy mode keeps its
    // original discovery/client path until the compatibility layer is retired.
    if (window.mosaicReactBridge) {
      const nativeWrite = window.mosaicReactBridge.ownsDiscussion && options.method && options.method !== "GET";
      const requestedGameId = state.game?.id;
      if (nativeWrite && requestedGameId) window.mosaicReactBridge.invalidateGameReads(requestedGameId);
      const result = await window.mosaicReactBridge.request(path, { ...options, token: state.token });
      api.lastEtag = result.etag;
      const payload = result.data;
      if (window.mosaicReactBridge.ownsDiscussion && options.method && options.method !== "GET"
          && payload.game?.id === state.game?.id) {
        // Native phase interfaces adopt only actor-specific reads. A delayed
        // legacy scoring/graph write must not roll back their newer projection.
        // Keep the entire current projection: an old write acknowledgement
        // may also describe an earlier phase/turn. Its fresh GET is authoritative.
        payload.game = state.game;
        window.mosaicReactBridge.invalidateGameReads(payload.game.id);
        window.dispatchEvent(new CustomEvent("mosaic:game-changed", { detail: { gameId: payload.game.id } }));
      }
      return payload;
    }
    if (!state.apiReady) {
      const ready = await discoverApiBase();
      if (!ready) {
        throw new Error("Shared multiplayer server is not reachable. Start it with node server.js and open the URL it prints.");
      }
    }

    const headers = {
      ...(options.headers || {}),
    };
    if (options.ifNoneMatch) headers["If-None-Match"] = options.ifNoneMatch;
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    if (options.rawBody !== undefined && options.contentType) headers["content-type"] = options.contentType;
    if (options.body !== undefined) headers["content-type"] = "application/json";

    let response;
    try {
      response = await fetch(apiUrl(path), {
        method: options.method || "GET",
        headers,
        body: options.rawBody !== undefined
          ? options.rawBody
          : options.body === undefined
            ? undefined
            : JSON.stringify(options.body),
      });
    } catch {
      state.apiReady = false;
      const rediscovered = await discoverApiBase();
      if (rediscovered) return api(path, options);
      throw new Error("Shared multiplayer server is not reachable. Start it with node server.js and open the URL it prints.");
    }

    api.lastEtag = response.headers.get("etag") || "";
    if (response.status === 304) return { notModified: true };

    const responseText = await response.text();
    let payload = {};
    if (responseText) {
      try {
        payload = JSON.parse(responseText);
      } catch {
        payload = {};
      }
    }

    if (!response.ok) {
      const previousApiBase = state.apiBase || "";
      const authEndpoint = ["/api/login", "/api/register"].includes(path);
      const hasApiErrorPayload = Object.prototype.hasOwnProperty.call(payload, "error");
      const shouldTryAnotherApiBase = (!hasApiErrorPayload && [404, 405, 501].includes(response.status))
        || (authEndpoint && Boolean(previousApiBase) && [401, 409].includes(response.status));
      if (shouldTryAnotherApiBase) {
        state.apiReady = false;
        const rediscovered = await discoverApiBase({ skip: [previousApiBase] });
        if (rediscovered && (state.apiBase || "") !== previousApiBase) return api(path, options);
        state.apiBase = previousApiBase;
      }
      if (response.status === 401 && state.token && !authEndpoint && path !== "/api/logout") {
        // The stored token no longer matches a server session (logged out in
        // another tab, server store reset, ...). Return to the landing page.
        handleSessionExpired();
        const sessionError = new Error("Your session has expired. Please log in again.");
        sessionError.status = 401;
        throw sessionError;
      }
      const textDetail = responseText && !payload.error
        ? ` ${responseText.slice(0, 120).replace(/\s+/g, " ")}`
        : "";
      const error = new Error(payload.error || `HTTP ${response.status} from ${apiUrl(path)}.${textDetail}`);
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  }

  async function discoverApiBase(options = {}) {
    if (window.mosaicReactBridge) {
      try {
        const result = await window.mosaicReactBridge.request("/api/health", { token: "" });
        state.apiInfo = result.data; state.apiBase = ""; state.apiReady = true;
        return true;
      } catch { state.apiReady = false; return false; }
    }
    return discoverApiBaseFromCandidates(apiBaseCandidates(options));
  }

  async function discoverApiBaseFromCandidates(candidates) {
    for (const candidate of candidates) {
      try {
        const response = await fetch(`${candidate}/api/health`, {
          method: "GET",
          cache: "no-store",
        });
        if (!response.ok) continue;
        const info = await response.json();
        state.apiInfo = info && typeof info === "object" ? info : null;
        state.apiBase = candidate;
        if (candidate) {
          safeStorageSet("mpApiBase", candidate);
        } else {
          safeStorageRemove("mpApiBase");
        }
        state.apiReady = true;
        if (candidate && shouldMoveToDiscoveredServer(candidate)) {
          setStatus(`Opening shared server at ${candidate}...`);
          window.location.replace(`${candidate}${window.location.pathname}${window.location.search}${window.location.hash}`);
        }
        return true;
      } catch {
        // Try the next likely local server.
      }
    }
    state.apiReady = false;
    return false;
  }

  function shouldMoveToDiscoveredServer(candidate) {
    if (!candidate || candidate === window.location.origin) return false;
    try {
      const current = new URL(window.location.origin);
      const discovered = new URL(candidate);
      const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
      return current.protocol === discovered.protocol
        && localHosts.has(current.hostname)
        && localHosts.has(discovered.hostname)
        && current.port !== discovered.port;
    } catch {
      return false;
    }
  }

  function apiBaseCandidates(options = {}) {
    const candidates = [];
    const skip = new Set(options.skip || []);
    const add = (value) => {
      if (skip.has(value)) return;
      if (!candidates.includes(value)) candidates.push(value);
    };

    add("");
    const cachedApiBase = state.apiBase || "";
    if (cachedApiBase) add(cachedApiBase);

    const protocols = window.location.protocol === "https:" ? ["https:", "http:"] : ["http:"];
    const hosts = [
      window.location.hostname,
      "localhost",
      "127.0.0.1",
    ].filter(Boolean);

    protocols.forEach((protocol) => {
      [...new Set(hosts)].forEach((host) => {
        for (let port = 8000; port <= 8010; port += 1) {
          const candidate = `${protocol}//${host}:${port}`;
          if (candidate !== window.location.origin) add(candidate);
        }
      });
    });
    return candidates;
  }

  return { api, apiUrl, discoverApiBase };
}
