"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { URL } = require("node:url");

function createHttpServer({ engine, gameDataFromZip, store, saveStore, storeRevTag, ROOT, STORE_PATH, BUILD_ID, STATIC_ROOT, frontendFiles }) {
const approvedFrontendFiles = new Set(frontendFiles);
const realStaticRoot = fs.realpathSync(STATIC_ROOT);
function corsHeaders() {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type,authorization,if-none-match",
    "access-control-expose-headers": "etag",
  };
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...corsHeaders(),
  });
  res.end(JSON.stringify(body));
}

function sendError(res, error) {
  const status = Number(error.status || 500);
  sendJson(res, status, {
    error: error.message || "Server error.",
  });
  if (status >= 500) console.error(error);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        const error = new Error("Request body too large.");
        error.status = 413;
        reject(error);
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const error = new Error("Invalid JSON request body.");
        error.status = 400;
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function parseRawBody(req, limit = 100_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        const error = new Error("ZIP file is too large.");
        error.status = 413;
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function authToken(req) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : "";
}

function requireAuth(req) {
  const token = authToken(req);
  const user = engine.userForToken(store, token);
  if (!user) {
    const error = new Error("Authentication required.");
    error.status = 401;
    throw error;
  }
  return { user, token };
}

function routeParts(url) {
  return url.pathname.split("/").filter(Boolean);
}

async function handleApi(req, res, url) {
  const parts = routeParts(url);
  const method = req.method;
  const isZipImport = method === "POST"
    && parts[0] === "api"
    && parts[1] === "games"
    && parts[2]
    && parts[3] === "import-zip";
  const body = ["POST", "PUT", "PATCH"].includes(method) && !isZipImport ? await parseBody(req) : {};

  if (method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      build: BUILD_ID,
      root: ROOT,
      storePath: STORE_PATH,
      sample: {
        joinCode: store.metadata.sampleJoinCode || "RIVER7",
        teacher: "teacher / teacher123",
        students: ["maya / student123", "liam / student123", "noah / student123"],
      },
    });
    return;
  }

  if (method === "GET" && url.pathname === "/api/debug") {
    sendJson(res, 200, {
      ok: true,
      build: BUILD_ID,
      root: ROOT,
      storePath: STORE_PATH,
      userCount: store.users.length,
      gameCount: store.games.length,
    });
    return;
  }

  if (method === "GET" && url.pathname === "/api/sample") {
    sendJson(res, 200, {
      joinCode: store.metadata.sampleJoinCode || "RIVER7",
      credentials: {
        teacher: { username: "teacher", password: "teacher123" },
        students: [
          { username: "maya", password: "student123" },
          { username: "liam", password: "student123" },
          { username: "noah", password: "student123" },
        ],
      },
    });
    return;
  }

  if (method === "POST" && url.pathname === "/api/register") {
    let status = 201;
    let user;
    try {
      user = engine.registerUser(store, body);
    } catch (error) {
      if (error.status !== 409) throw error;
      user = engine.resetUserPassword(store, body);
      status = 200;
    }
    const { token } = engine.createAuthSession(store, user.id);
    saveStore();
    sendJson(res, status, { user, token });
    return;
  }

  if (method === "POST" && url.pathname === "/api/login") {
    const result = engine.loginUser(store, body);
    saveStore();
    sendJson(res, 200, result);
    return;
  }

  const { user, token } = requireAuth(req);

  if (method === "POST" && url.pathname === "/api/logout") {
    engine.logoutToken(store, token);
    saveStore();
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === "GET" && url.pathname === "/api/me") {
    sendJson(res, 200, { user: engine.publicUser(user) });
    return;
  }

  if (method === "GET" && url.pathname === "/api/games") {
    sendJson(res, 200, { games: engine.listGamesForUser(store, user.id) });
    return;
  }

  if (method === "POST" && url.pathname === "/api/games") {
    const game = engine.createGame(store, user.id, body);
    saveStore();
    sendJson(res, 201, { game });
    return;
  }
  const endGameMatch = url.pathname.match(/^\/api\/games\/([^/]+)\/end$/);

  if (method === "POST" && endGameMatch) {
    const gameId = decodeURIComponent(endGameMatch[1]);
    const game = engine.endGame(store, user.id, gameId);
    saveStore();
    sendJson(res, 200, { game });
    return;
  }

  if (method === "POST" && url.pathname === "/api/games/join") {
    const game = engine.joinGame(store, user.id, body.joinCode);
    saveStore();
    sendJson(res, 200, { game });
    return;
  }

  if (parts[0] === "api" && parts[1] === "games" && parts[2]) {
    const gameId = parts[2];

    if (method === "GET" && parts.length === 3) {
      // The full game view is large (imported images ride inside puzzleData),
      // so polls revalidate against the store revision instead of re-downloading.
      const etag = storeRevTag(gameId);
      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, { etag, "cache-control": "no-store", ...corsHeaders() });
        res.end();
        return;
      }
      res.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        etag,
        ...corsHeaders(),
      });
      res.end(JSON.stringify({ game: engine.getGameView(store, gameId, user.id) }));
      return;
    }

    if (method === "GET" && parts[3] === "puzzle-progress") {
      sendJson(res, 200, { progress: engine.getPuzzleProgress(store, gameId, user.id) });
      return;
    }

    if (method === "POST" && parts[3] === "puzzle-progress") {
      const progress = engine.savePuzzleProgress(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 200, { progress });
      return;
    }

    if (method === "POST" && parts[3] === "collaborative-puzzle-progress") {
      const progress = engine.saveCollaborativePuzzleProgress(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 200, { progress });
      return;
    }

    if (method === "POST" && parts[3] === "import-zip") {
      const zipBuffer = await parseRawBody(req);
      const title = String(url.searchParams.get("title") || "").trim();
      const importedGameData = gameDataFromZip(zipBuffer, { title });
      const result = engine.importGameData(store, gameId, user.id, importedGameData);
      saveStore();
      sendJson(res, 200, result);
      return;
    }

    if (method === "POST" && parts[3] === "evidence-requirements") {
      const game = engine.configureEvidenceRequirements(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 200, { game });
      return;
    }

    if (method === "POST" && parts[3] === "texts") {
      const text = engine.addSourceText(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 201, { text, game: engine.getGameView(store, gameId, user.id) });
      return;
    }

    if (method === "POST" && parts[3] === "nodes") {
      const node = engine.addGraphNode(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 201, { node, game: engine.getGameView(store, gameId, user.id) });
      return;
    }

    if (method === "POST" && parts[3] === "edges" && parts[4] === "start") {
      const edge = engine.addStartingEdge(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 201, { edge, game: engine.getGameView(store, gameId, user.id) });
      return;
    }

    if (method === "POST" && parts[3] === "edges" && parts[4] === "gold") {
      const edge = engine.addGoldEdge(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 201, { edge, game: engine.getGameView(store, gameId, user.id) });
      return;
    }

    if (method === "POST" && parts[3] === "phase") {
      const game = engine.setGamePhase(store, gameId, user.id, body.phase);
      saveStore();
      sendJson(res, 200, { game });
      return;
    }

    if (method === "DELETE" && parts[3] === "players" && parts[4]) {
      const game = engine.removePlayer(store, gameId, user.id, parts[4]);
      saveStore();
      sendJson(res, 200, { game });
      return;
    }

    if (method === "POST" && parts[3] === "proposals" && parts.length === 4) {
      const proposal = engine.submitProposal(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 201, { proposal, game: engine.getGameView(store, gameId, user.id) });
      return;
    }

    if (method === "POST" && parts[3] === "proposals" && parts[5] === "execute") {
      const game = engine.executeProposal(store, gameId, user.id, parts[4]);
      saveStore();
      sendJson(res, 200, { game });
      return;
    }

    if (method === "POST" && parts[3] === "moves") {
      const game = engine.executeNodeMove(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 200, { game });
      return;
    }

    if (method === "POST" && parts[3] === "construction" && parts[4] === "submit") {
      const game = engine.submitConstructionTurn(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 200, { game });
      return;
    }

    if (method === "POST" && parts[3] === "construction" && parts[4] === "reset") {
      const game = user.role === "teacher"
        ? engine.resetCollaborativeConstruction(store, gameId, user.id)
        : engine.undoCollaborativeConstruction(store, gameId, user.id);
      saveStore();
      sendJson(res, 200, { game });
      return;
    }

    if (method === "POST" && parts[3] === "proposals" && parts[5] === "score") {
      const game = engine.scoreProposal(store, gameId, user.id, parts[4]);
      saveStore();
      sendJson(res, 200, { game });
      return;
    }

    if (method === "POST" && parts[3] === "chat") {
      const chat = engine.addChatMessage(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 201, { chat, game: engine.getGameView(store, gameId, user.id) });
      return;
    }

    if (method === "DELETE" && parts[3] === "chat" && parts[4]) {
      const result = engine.deleteChatMessage(store, gameId, user.id, parts[4]);
      saveStore();
      sendJson(res, 200, result);
      return;
    }

    if (method === "POST" && parts[3] === "discussion") {
      const game = engine.updateDiscussionFocus(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 200, { game });
      return;
    }

    if (method === "POST" && parts[3] === "correction-choices") {
      const choice = engine.addCorrectionChoice(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 201, { choice, game: engine.getGameView(store, gameId, user.id) });
      return;
    }

    if (method === "POST" && parts[3] === "corrections" && parts.length === 4) {
      const game = engine.submitCorrection(store, gameId, user.id, body);
      saveStore();
      sendJson(res, 201, { game });
      return;
    }

    if (method === "POST" && parts[3] === "corrections" && parts[5] === "approve") {
      const game = engine.approveCorrection(store, gameId, user.id, parts[4]);
      saveStore();
      sendJson(res, 200, { game });
      return;
    }
  }

  const error = new Error("API route not found.");
  error.status = 404;
  throw error;
}

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

function staticPathIsContained(root, file) {
  const relative = path.relative(root, file);
  return !path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`);
}

function staticError(res, status) {
  res.writeHead(status);
  res.end(status === 404 ? "Not found" : "Server error");
}

function serveStatic(req, res) {
  let requestedPath;
  try {
    // Inspect the raw path before URL parsing can normalize traversal segments.
    requestedPath = decodeURIComponent(req.url.split(/[?#]/, 1)[0]);
  } catch {
    staticError(res, 404);
    return;
  }
  if (!requestedPath.startsWith("/") || requestedPath.startsWith("//")
    || /[\\\x00:]/.test(requestedPath)
    || requestedPath.split("/").some(part => part === "." || part === "..")) {
    staticError(res, 404);
    return;
  }
  const name = requestedPath === "/" ? "index.html" : requestedPath.slice(1);
  const filePath = path.resolve(STATIC_ROOT, name);
  if (!approvedFrontendFiles.has(name) || !staticPathIsContained(STATIC_ROOT, filePath)) {
    staticError(res, 404);
    return;
  }
  fs.realpath(filePath, (error, realFilePath) => {
    if (error) {
      staticError(res, ["ENOENT", "ENOTDIR", "ELOOP"].includes(error.code) ? 404 : 500);
      return;
    }
    if (!staticPathIsContained(realStaticRoot, realFilePath)) {
      staticError(res, 404);
      return;
    }
    fs.stat(realFilePath, (error, stat) => {
      if (error || !stat.isFile()) {
        staticError(res, error && !["ENOENT", "ENOTDIR"].includes(error.code) ? 500 : 404);
        return;
      }
      fs.readFile(realFilePath, (error, data) => {
        if (error) {
          staticError(res, ["ENOENT", "ENOTDIR"].includes(error.code) ? 404 : 500);
          return;
        }
        res.writeHead(200, {
          "content-type": CONTENT_TYPES[path.extname(filePath)] || "application/octet-stream",
          "cache-control": "no-store",
          "x-nsf-game-build": BUILD_ID,
        });
        res.end(data);
      });
    });
  });
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  } catch {
    staticError(res, 404);
    return;
  }
  if (req.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    handleApi(req, res, url).catch((error) => sendError(res, error));
    return;
  }
  serveStatic(req, res);
});

  return server;
}

module.exports = { createHttpServer };
