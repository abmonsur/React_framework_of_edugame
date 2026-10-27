import path from "node:path";
import fs from "node:fs";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import type { Server } from "socket.io";
import { createApiRouter } from "./routes/api.js";
import { errorHandler } from "./middleware/errors.js";
import type { LegacyEngine } from "./types/legacy.js";
import type { GameStore } from "./services/store.js";

export function createApplication(options: { engine: LegacyEngine; gameDataFromZip: any; store: GameStore; frontendOrigin: string; projectRoot: string; io?: Server; persistence?: "json" | "postgres" | "memory" }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use(cors({ origin: options.frontendOrigin.split(",").map((value) => value.trim()), allowedHeaders: ["content-type", "authorization", "if-none-match"], exposedHeaders: ["etag"] }));
  app.use(express.json({ limit: "1mb" }));
  app.get("/api/health", (_request, response) => response.json({ ok: true, build: "react-express-v1", realtime: true, persistence: options.persistence || "memory" }));
  app.use("/api", createApiRouter(options));

  const frontend = path.join(options.projectRoot, "frontend/dist");
  if (fs.existsSync(frontend)) {
    app.use(express.static(frontend, { index: false, fallthrough: true }));
    app.use((_request, response) => response.sendFile(path.join(frontend, "index.html")));
  } else {
    app.get("/", (_request, response) => response.status(503).send("Frontend build missing. Run npm run build."));
  }
  app.use(errorHandler);
  return app;
}
