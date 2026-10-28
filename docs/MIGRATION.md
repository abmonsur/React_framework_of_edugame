# Migration summary

> Historical initial migration report. The compatibility-host description below is superseded by Stages 10–12. For current native React ownership, retained standalone boundaries and release blockers, read [ARCHITECTURE.md](ARCHITECTURE.md) and [FRONTEND_STAGE_12.md](FRONTEND_STAGE_12.md).

## Reused unchanged

- Puzzle generation from events/arguments and SIM ZIP import
- Puzzle pieces, board positioning, pointer drag/drop and connector behavior
- SVG graph layout, edge rendering, zoom and pan
- Individual puzzle-progress serialization
- Graph/event/source lens views
- Exact graph scoring, issue categories, correction scoring and final results
- Teacher phase controls, proposal review, chat/discussion and round-robin rules
- Existing CSS, assets and visual hierarchy

## Refactored

- Static-page bootstrapping is now a React/Vite application with React Router.
- Shared network/realtime structures are TypeScript contracts.
- The handwritten Node HTTP server is replaced by modular Express routing and middleware.
- Persistence is repository-based: local runs default to an atomic JSON file with no external service, while deployments can opt into Prisma/PostgreSQL.
- ETag polling remains compatible; Socket.IO adds authenticated rooms, presence, reconnection recovery and optimistic revision checks.
- Duplicate registration can no longer reset an existing user's password.

## Incremental React strategy

`LegacyGameHost` loads the generated legacy shell only after React mounts, then starts the established ES modules. `components/index.tsx` defines stable replacement boundaries (`GameBoard`, `PuzzlePiece`, `LensViewer`, `CollaborativeGraph`, dashboards, score and tutorial). Moving behavior across those boundaries can now happen independently, with browser regressions protecting parity.

## Known gaps (pre-existing unless noted)

- The existing game models a single classroom-wide collaborative group. Prisma includes `Team` and `TeamMembership`, but multi-team assignment, team-specific views and teacher UI are not invented in this migration. They need a separately specified domain/UI increment.
- Lens review is an interactive comparison view, not a persisted annotation workflow. `LensReview` is modeled for that future extraction but is not exposed as a new feature.
- The compatibility React host still contains direct DOM manipulation internally. This is the deliberate behavior-preserving boundary, not the final component conversion.
- The established collaborative renderer still uses its REST mutation paths. React now owns the Socket.IO lifecycle and triggers immediate authorized refreshes for game, phase and graph events; conditional ETag polling remains as a reconnection fallback. Direct authoritative socket graph operations, conflict rejection and recovery are covered by a three-client integration test.
- The normalized Prisma tables are modeled and migrated, but PostgreSQL compatibility mode still treats `LegacyStore` as authoritative. Service-by-service normalized writes remain future migration work.
- The Playwright run currently passes 30/49 cases. Beyond the previously documented results-graph geometry defect, current failures cluster around puzzle submission/attribution setup, lens geometry and remote viewport focus. Artifacts are retained and the assertions were not weakened.
- Animated characters, AI guidance, analytics and progress tracking were not added because they were future scope.
