"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { URL } = require("node:url");

const engine = require("./game_engine");
const { gameDataFromZip } = require("./zip_import");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8000);
const STORE_PATH = process.env.GAME_STORE_PATH || path.join(ROOT, "data", "game_store.json");
const BUILD_ID = "shared-puzzle-board-v44";

let store = loadStore();
engine.seedSampleStore(store);
saveStore();

function loadStore() {
  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    return engine.ensureStoreShape(JSON.parse(raw));
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.warn(`Could not load ${STORE_PATH}: ${error.message}`);
    }
    return engine.createEmptyStore();
  }
}

function saveStore() {
  store.metadata = store.metadata || {};
  store.metadata.rev = (store.metadata.rev || 0) + 1;
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(store, null, 2)}\n`);
  fs.renameSync(tmpPath, STORE_PATH);
}

function storeRevTag(gameId) {
  return `W/"${gameId}-${store.metadata?.rev || 0}"`;
}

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

function serveStatic(req, res, url) {
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = path.normalize(path.join(ROOT, requestedPath));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(error.code === "ENOENT" ? 404 : 500);
      res.end(error.code === "ENOENT" ? "Not found" : "Server error");
      return;
    }
    res.writeHead(200, {
      "content-type": CONTENT_TYPES[path.extname(filePath)] || "application/octet-stream",
      "cache-control": "no-store",
      "x-nsf-game-build": BUILD_ID,
      "x-nsf-game-root": ROOT,
    });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (req.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    handleApi(req, res, url).catch((error) => sendError(res, error));
    return;
  }
  serveStatic(req, res, url);
});

function listenWithFallback(port, explicitPort = Boolean(process.env.PORT)) {
  const onError = (error) => {
    server.off("listening", onListening);
    if (error.code === "EADDRINUSE" && !explicitPort && port < 8010) {
      console.warn(`Port ${port} is already in use; trying ${port + 1}.`);
      listenWithFallback(port + 1, explicitPort);
      return;
    }
    console.error(error);
    process.exit(1);
  };

  const onListening = () => {
    server.off("error", onError);
    const address = server.address();
    const actualPort = typeof address === "object" ? address.port : port;
    console.log(`MOSAIC GAME server listening at http://localhost:${actualPort}`);
    console.log(`Serving ${ROOT} (${BUILD_ID})`);
    console.log(`Multiplayer sample join code: ${store.metadata.sampleJoinCode || "RIVER7"}`);
  };

  server.once("error", onError);
  server.once("listening", onListening);
  server.listen(port);
}

if (require.main === module) {
  listenWithFallback(PORT);
}

module.exports = { server, loadStore, saveStore };
