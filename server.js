"use strict";

const engine = require("./game_engine");
const { gameDataFromZip } = require("./zip_import");
const { createStore } = require("./backend/store");
const { createHttpServer } = require("./backend/http");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8000);
const BUILD_ID = "shared-puzzle-board-v44";

const { store, STORE_PATH, loadStore, saveStore, storeRevTag } = createStore({ engine, ROOT });
engine.seedSampleStore(store);
saveStore();

const server = createHttpServer({
  engine, gameDataFromZip, store, saveStore, storeRevTag, ROOT, STORE_PATH, BUILD_ID,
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
