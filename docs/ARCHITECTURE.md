# MOSAIC architecture after the React migration

The active application is `frontend/` + `backend/src/`; `npm run dev` and `npm start` select this implementation. Stage 12's evidence and release limits are in [FRONTEND_STAGE_12.md](FRONTEND_STAGE_12.md). Earlier stage reports describe historical transitions and must not be read as the current boot path.

## Rendering and state ownership

`frontend/src/main.tsx` mounts `BrowserRouter → SessionProvider → App → NativeScreens`. The screens, private board, submitted graphs, comparison lenses, collaborative board, discussion/chat/corrections and Results are native React TypeScript components. Graph elements are React-owned HTML/SVG. `frontend/tsconfig.app.json` uses strict TypeScript and `allowJs:false`.

| Concern | Owner and boundary |
| --- | --- |
| Identity/restoration/expiry/logout | `state/session.tsx` SessionStore and `services/api.ts`; request cancellation, identity generations and scoped errors |
| Routes and workspace | App/NativeScreens, `state/workspace.ts`, MainNavigation/WorkspaceChrome; mounted feature identity survives tab changes |
| Current actor-specific GameView | SessionStore loadGame; REST reads with ETag, read/write generations, route and construction revision guards |
| Realtime | One `services/realtime.ts` lifecycle per authenticated identity. Selected game room leave/join, reconnect/recover, listener cleanup and coalesced actor-specific REST refresh |
| Private progress | `puzzle/usePuzzleDraft.ts`; one snapshot with identity-scoped storage, dirty/gesture guards, debounce/save/retry. Scoped registerPuzzle exposes proposal/flush only |
| Collaborative edits | `collaboration/useConstruction.ts`; provisional draft and revision, permission gates, server submit receipt/retry and reconciliation. Accepted shared graph belongs to server |
| Geometry/viewport | `puzzle/geometry.ts`, measureGraph/viewport/hooks; submissions/results geometry hooks. Independent namespace for private/shared/submitted/lens/results graphs |
| Chat/corrections | `discussion/` hooks/components; scoped draft and mutation state; write acknowledgment causes recovery rather than replacing newer GameView |
| Results | `results/` presents server score data; no new scoring formula in React |
| Data transformations | `puzzle/arguments.ts`, `puzzle/model.ts`, `submissions/reference.ts`/context. Historical JSON helper internals retain broad explicit types; typed interfaces do not imply complete runtime validation |

The 0–100% zoom contract is fit-to-max interpolation: 0% is fitted scale, 100% is maximum 1.5, Reset returns to fit. Neither percentage means an arbitrary CSS scale of 1. Pointer/card/connector/viewport interactions share gesture guards; incoming refreshes defer replacing active drafts. Stage 12 keyboard connectors select a relation, Tab to a card, confirm with Enter/Space or cancel with Escape, using the same `place(..., true)` transformation and permissions.

## Transport and backend

`services/api.ts` uses same-origin `/api/` requests with bearer auth, 20-second timeout, AbortController and error propagation. Gameplay writes currently use REST. Socket invalidations/recovery accelerate refresh; a nonstacking 3-second conditional poll remains. This is not an all-socket graph editor, nor are provisional edits continuously broadcast.

`backend/src/app.ts` installs Express middleware/static serving; routes invoke `services/legacy-engine.ts`, which loads `game_engine.js` and `backend/imports/zip.js`. The JS engine remains the authority for access, roles, phases, proposals, turn sequencing, discussion, corrections and results. It requires `backend/domain/scoring.js`, `construction-history.js` and `badges.js`. The Express transport is TypeScript; the domain has not been wholly ported.

`backend/domain/badges.js` computes the three performance badges (Puzzle Builder, Analyzer, Rectifier) from existing per-player participation counters and phase-tagged chat messages; `buildFinalResults` in `game_engine.js` attaches the awards to `finalResults.badges` and to each player's `individualParticipation[].badges`. No new scoring formula exists in React — `results/ResultsPanel.tsx` only renders what the server returns.

`backend/src/sockets/game.ts` supports game rooms, presence, graph:update with expected revision, and graph:recover. There are no team-specific native rooms or independent teams per game. The active React client does not install raw room-wide GameView as its actor state. **This client-side precaution does not fix server disclosure:** Stage 12 confirmed that direct graph:update broadcasts the sender's private puzzleProgress to other members, and existing sockets retain authority after token logout. See release blockers before deployment.

## Persistence

`services/store.ts` chooses JSON by default; PostgreSQL/Docker are unnecessary locally. JSON saves serialize snapshots through one process-local queue and atomic rename. It is not a multi-process database, distributed lock, backup or durability/restore certification.

Optional Prisma persistence loads/upserts `LegacyStore(id=primary).data`. User/AuthSession/GameSession/Team/TeamMembership/GraphSubmission/LensReview schemas exist but are not populated or queried by gameplay repositories. Schema validation/client generation are distinct from a live PostgreSQL integration test or normalization. No normalized dual-write is implemented.

## Retained JavaScript and separate applications

| Files | Current classification |
| --- | --- |
| `game_engine.js`, `backend/domain/{scoring,construction-history}.js`, `backend/imports/zip.js` | Active backend domain/import dependencies; preserve |
| `styles.css`, `styles/`, `Mosaiclogo1.png` | Required shared presentation assets copied unchanged by frontend/scripts/sync-assets.mjs |
| `client/puzzle/scoring.js` | Retained standalone scorer, copied verbatim to `/standalone/puzzle-scoring.js`; independently importable factory, no native application initialization |
| Root `app.js`, `multiplayer.js`, `client/**`, `templates/**`, `scripts/{build,build-html,frontend-files}.cjs`, `server.js`, legacy HTTP/store/static modules | Separate standalone/legacy application and build. Not imported by native React; preserve its internal dependency tree |
| `legacy/**` | Historical snapshot; no active native import, retained for recovery/reference |
| `client/{comparison,puzzle}/react-adapter.js`, `client/workspace/react-boundary.js` | Retired native compatibility bridge files still listed by standalone build; do not infer safe whole-file deletion from lack of native imports |
| `frontend/src/components/index.tsx` | Unused early migration shell exports; not actual current gameplay components |
| `frontend/src/components/LegacyGameHost.tsx`, `services/legacy-markup.ts` | Unit-test-only parser re-export/helper; no host component, renderer, hidden DOM, portal or production import |
| `frontend/scripts/sync-legacy.mjs`, `frontend/src/pages/LegacyGamePage.tsx` | Already deleted before Stage 12 as part of Stage 10; do not restore |

The native build only synchronizes shared presentation assets and the isolated standalone scorer. `npm run build:legacy` explicitly builds the separate root `dist/`; `npm run test:browser` starts `server.js` via fixtures and tests that application, not native React. Serving `/standalone/puzzle-scoring.js` does not expose a complete native standalone-checker screen. Successful external semantic-model inference is not verified.

No standalone modules were deleted to claim migration completeness. A future backend/domain rewrite, normalized database migration, legacy support policy or API/security contract change needs separate approval and regression coverage.
