# Architecture

## Current request path

```text
React Router -> LegacyGameHost -> established puzzle/lens/graph modules
                          |
                          +-> Express REST API -> authorization -> domain engine
                          |                                      -> scoring/import logic
                          +-> Socket.IO -> game room -> revision validation
                                                     -> authoritative domain mutation
                                                            |
                                                    persistence repository
                                                       /          \
                                              local JSON       Prisma/PostgreSQL
```

The compatibility host is intentional: DOM behavior with thousands of lines of geometry, pointer handling and SVG edge layout remains unchanged while React owns application bootstrapping and routing. New UI can replace the exported component boundaries one at a time.

## Existing implementation studied

- `game_engine.js` owns authentication records, games, phase rules, access filtering, proposals, round-robin turns, discussion, corrections and final results.
- `client/puzzle/` owns import, rendering, pointer/keyboard interactions, progress serialization and semantic scoring.
- `client/graphs/` owns graph geometry, SVG rendering, zoom and submission views.
- `client/comparison/` implements graph, event and source-text lenses.
- `client/multiplayer/` implements proposals, chat, discussion, move history, corrections and results.
- `backend/imports/zip.js` parses SIM ZIPs; `backend/domain/scoring.js` is the canonical exact-edge evaluator.
- The server retains ETags and durable local JSON compatibility while adding optional PostgreSQL persistence and Socket.IO.

## Authorization boundaries

The domain engine remains the source of truth. Express authenticates every protected route, then the engine validates teacher/student role, game membership, node ownership, phase, current turn, and correction approval ownership. `getGameView` filters setup/initial data, hides other students' initial submissions during Phase 1, and hides gold edges until scoring (except for teachers).

Socket clients must authenticate during the handshake and pass `getGameView` authorization before joining `game:<id>`. Private puzzle progress uses REST and its contents are never broadcast. Collaborative updates require a validated payload and the caller's expected construction revision; stale operations are rejected and clients can request `graph:recover`. React owns the socket lifecycle and asks the established UI renderer to refresh immediately after authorized room events, while conditional ETag polling remains as a recovery fallback.

## Persistence

Local development defaults to an atomic JSON repository at `data/game_store.json`, so `npm start` has no external service dependency. Setting `PERSISTENCE_DRIVER=postgres` selects the Prisma repository for deployed or production-style environments. The checked-in Prisma schema models the target domain in normalized tables; during incremental migration, the complete established store is persisted atomically in `LegacyStore.data`, preventing loss of fields or behavior. The normalized models are ready for service-by-service extraction and are intentionally not dual-written yet.
