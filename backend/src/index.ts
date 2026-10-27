import "dotenv/config";
import http from "node:http";
import path from "node:path";
import { Server } from "socket.io";
import { readEnvironment } from "./config/env.js";
import { createApplication } from "./app.js";
import { engine, gameDataFromZip, projectRoot } from "./services/legacy-engine.js";
import { GameStore, JsonFileStoreRepository, PrismaStoreRepository, loadInitialStore } from "./services/store.js";
import { installGameSockets } from "./sockets/game.js";

async function main() {
  const env = readEnvironment();
  if (env.PERSISTENCE_DRIVER === "postgres" && !env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required when PERSISTENCE_DRIVER=postgres.");
  }
  const localStorePath = path.resolve(projectRoot, env.LOCAL_STORE_PATH || "data/game_store.json");
  const repository = env.PERSISTENCE_DRIVER === "postgres"
    ? new PrismaStoreRepository()
    : new JsonFileStoreRepository(localStorePath);
  const data = await loadInitialStore(repository, engine, env, projectRoot);
  const store = new GameStore(data, repository);
  const server = http.createServer();
  const io = new Server(server, { cors: { origin: env.FRONTEND_ORIGIN.split(",") } });
  const app = createApplication({ engine, gameDataFromZip, store, frontendOrigin: env.FRONTEND_ORIGIN, projectRoot, io, persistence: env.PERSISTENCE_DRIVER });
  server.on("request", app);
  installGameSockets(io, engine, store);
  server.listen(env.PORT, () => console.log(`MOSAIC server listening at http://localhost:${env.PORT} (${env.PERSISTENCE_DRIVER} persistence)`));
  const shutdown = async () => { await new Promise<void>((resolve) => io.close(() => resolve())); await repository.disconnect(); };
  process.on("SIGINT", () => void shutdown().finally(() => process.exit(0)));
  process.on("SIGTERM", () => void shutdown().finally(() => process.exit(0)));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
