export type LegacyStore = {
  metadata: Record<string, any>;
  counters: Record<string, number>;
  users: any[];
  sessions: any[];
  games: any[];
};

export interface LegacyEngine {
  [name: string]: any;
  createEmptyStore(): LegacyStore;
  ensureStoreShape(value: unknown): LegacyStore;
  seedSampleStore(store: LegacyStore): LegacyStore;
  userForToken(store: LegacyStore, token: string): any | null;
  getGameView(store: LegacyStore, gameId: string | string[], userId: string): any;
}

export interface StoreRepository {
  load(): Promise<LegacyStore | null>;
  save(store: LegacyStore): Promise<void>;
  disconnect(): Promise<void>;
}
