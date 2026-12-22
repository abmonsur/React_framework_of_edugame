import fs from "node:fs/promises";
import path from "node:path";
import { PrismaClient, Prisma } from "@prisma/client";
import type { Environment } from "../config/env.js";
import type { LegacyEngine, LegacyStore, StoreRepository } from "../types/legacy.js";

export class PrismaStoreRepository implements StoreRepository {
  constructor(private readonly prisma = new PrismaClient()) {}
  async load() {
    const row = await this.prisma.legacyStore.findUnique({ where: { id: "primary" } });
    return row?.data as LegacyStore | null;
  }
  async save(store: LegacyStore) {
    const data = store as unknown as Prisma.InputJsonValue;
    await this.prisma.legacyStore.upsert({
      where: { id: "primary" },
      create: { id: "primary", revision: Number(store.metadata?.rev || 0), data },
      update: { revision: Number(store.metadata?.rev || 0), data },
    });
  }
  async disconnect() { await this.prisma.$disconnect(); }
}

export class JsonFileStoreRepository implements StoreRepository {
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async load() {
    try {
      return JSON.parse(await fs.readFile(this.filePath, "utf8")) as LegacyStore;
    } catch (error: any) {
      if (error?.code === "ENOENT") return null;
      throw error;
    }
  }

  async save(store: LegacyStore) {
    const contents = `${JSON.stringify(store, null, 2)}\n`;
    const operation = this.writeQueue.catch(() => undefined).then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
      await fs.writeFile(temporaryPath, contents);
      await fs.rename(temporaryPath, this.filePath);
    });
    this.writeQueue = operation;
    await operation;
  }

  async disconnect() { await this.writeQueue; }
}

export class MemoryStoreRepository implements StoreRepository {
  value: LegacyStore | null = null;
  async load() { return this.value ? structuredClone(this.value) : null; }
  async save(store: LegacyStore) { this.value = structuredClone(store); }
  async disconnect() {}
}

export async function loadInitialStore(repository: StoreRepository, legacyEngine: LegacyEngine, env: Environment, root: string) {
  const persisted = await repository.load();
  // Older sessions can already be in Corrections when the server starts.
  // Resume from accepted edits and keep their existing round-robin position.
  function restore(value: unknown) {
    const data = legacyEngine.ensureStoreShape(value);
    for (const game of data.games) {
      if (game.phase === "corrections" && !game.correctionBoard && game.players?.length)
        legacyEngine.setGamePhase(data,game.id,game.teacherId,game.phase);
    }
    return data;
  }
  if (persisted) return restore(persisted);
  let store: LegacyStore | null = null;
  if (env.IMPORT_LEGACY_STORE) {
    const source = env.LEGACY_STORE_PATH || path.join(root, "data/game_store.json");
    try { store = restore(JSON.parse(await fs.readFile(source, "utf8"))); }
    catch (error: any) { if (error?.code !== "ENOENT") throw error; }
  }
  store ||= legacyEngine.createEmptyStore();
  legacyEngine.seedSampleStore(store);
  await repository.save(store);
  return store;
}

export class GameStore {
  constructor(public readonly data: LegacyStore, private readonly repository: StoreRepository) {}
  async persist() {
    this.data.metadata ||= {};
    this.data.metadata.rev = Number(this.data.metadata.rev || 0) + 1;
    await this.repository.save(this.data);
  }
  revision(gameId: string | string[]) { return `W/\"${String(gameId)}-${this.data.metadata?.rev || 0}\"`; }
}
