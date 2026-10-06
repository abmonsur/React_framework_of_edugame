"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { frontendFiles } = require("./scripts/frontend-files.cjs");
const engine = require("./game_engine");
const { gameDataFromZip } = require("./zip_import");
const { createStore } = require("./backend/store");
const { createHttpServer } = require("./backend/http");

const ROOT = __dirname;
const STATIC_ROOT = path.join(ROOT, "dist");
const PORT = Number(process.env.PORT || 8000);
const BUILD_ID = "shared-puzzle-board-v44";

function validateFrontendBuild() {
  try {
    const rootStat = fs.lstatSync(STATIC_ROOT);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error("Invalid static directory");
    const realRoot = fs.realpathSync(STATIC_ROOT);
    for (const name of frontendFiles) {
      const file = path.resolve(STATIC_ROOT, name);
      const relative = path.relative(STATIC_ROOT, file);
      if (path.isAbsolute(relative) || relative === ".." || relative.startsWith(`..${path.sep}`)) {
        throw new Error("Invalid frontend path");
      }
      const stat = fs.lstatSync(file);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Invalid frontend file");
      const realRelative = path.relative(realRoot, fs.realpathSync(file));
      if (path.isAbsolute(realRelative) || realRelative === ".." || realRelative.startsWith(`..${path.sep}`)) {
        throw new Error("Frontend file escapes static directory");
      }
    }
  } catch {
    throw new Error("Frontend build not found or incomplete. Run npm run build.");
  }
}

// Fail before opening, seeding or writing a game store.
validateFrontendBuild();

const { store, STORE_PATH, loadStore, saveStore, storeRevTag } = createStore({ engine, ROOT });
engine.seedSampleStore(store);
saveStore();

const server = createHttpServer({
  engine, gameDataFromZip, store, saveStore, storeRevTag, ROOT, STORE_PATH, BUILD_ID,
  STATIC_ROOT, frontendFiles,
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
    console.log(`Serving ${STATIC_ROOT} (${BUILD_ID})`);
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
