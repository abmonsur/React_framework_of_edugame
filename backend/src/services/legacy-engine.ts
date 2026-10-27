import path from "node:path";
import type { LegacyEngine } from "../types/legacy.js";

const root = path.resolve(__dirname, "../../..");
export const projectRoot = root;
export const engine = require(path.join(root, "game_engine.js")) as LegacyEngine;
export const { gameDataFromZip } = require(path.join(root, "backend/imports/zip.js")) as {
  gameDataFromZip(buffer: Buffer, options?: { title?: string }): unknown;
};
