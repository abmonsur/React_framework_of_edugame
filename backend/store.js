"use strict";

const fs = require("node:fs");
const path = require("node:path");

function createStore({ engine, ROOT }) {
const STORE_PATH = process.env.GAME_STORE_PATH || path.join(ROOT, "data", "game_store.json");
let store = loadStore();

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

  return { store, STORE_PATH, loadStore, saveStore, storeRevTag };
}

module.exports = { createStore };
