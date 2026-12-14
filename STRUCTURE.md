# MOSAIC — Structure & Frameworks

> **Maintenance note:** This file is kept in sync with the codebase. Update it after any change that
> adds/removes a framework, dependency, workspace, or top-level directory, or that moves a
> responsibility between layers (frontend/backend/legacy). Last reviewed: 2026-11-04
> (base commit `ef80990`; current working tree adds the quality-based badges and strength profiles
> described in §2.7).

---

## 1. Quick summary

MOSAIC is an educational graph-building game, migrated from a hand-rolled vanilla-JS/HTML
client + Node HTTP server into a typed npm-workspaces monorepo:

| Layer | Tech |
| --- | --- |
| Frontend | **React 19** + **TypeScript**, **Vite 7** dev/build, **React Router 7** |
| Backend | **Node.js** + **Express 5** (TypeScript), **Socket.IO 4** for realtime |
| Shared types | `@mosaic/shared` TS package imported by both frontend and backend |
| Persistence | JSON file store by default; optional **PostgreSQL** via **Prisma 6** |
| Game rules engine | Legacy `game_engine.js` (plain JS) — still the authority, called from the TS backend |
| Game phases | `setup → initial_proposals → collaborative_construction → scoring_discussion → corrections → final_results`, each driven by `game_engine.js`; see §2.7 |
| Badges | Seven threshold badges (Sharp Reader, Evidence Detective, Master Builder, Fixer, Independent Thinker, Team Player, Discussion Leader) plus a per-student strength/tip profile, computed server-side in `backend/domain/badges.js` at `final_results`; see §2.7 |
| Testing | **Vitest** (frontend/backend unit), **Playwright** (browser, legacy standalone app only) |
| Legacy app | Full vanilla JS/HTML/CSS app preserved at repo root and under `legacy/`, not imported by React |

Monorepo is managed with **npm workspaces** (`frontend`, `backend`, `shared`), orchestrated with
`concurrently` for `npm run dev`. Node `>=20` is required (pinned via `.nvmrc`).

---

## 2. Deeper structure

### 2.1 Monorepo layout

```
.
├── frontend/        # Active React + TS client (Vite)
├── backend/         # Active Express + TS server (Prisma, Socket.IO)
├── shared/          # @mosaic/shared — TS types shared by frontend/backend
├── game_engine.js   # Legacy JS rules engine, still required by backend/src/services/legacy-engine.ts
├── backend/domain/  # Legacy JS domain modules (scoring, construction-history, connection-evidence, semantic-arguments) — required by game_engine.js
├── client/, templates/, styles/, app.js, server.js, multiplayer.js
│                    # Separate standalone/legacy vanilla-JS application (own build, own server)
├── legacy/          # Frozen historical snapshot of the pre-migration app, kept for reference
├── scripts/         # build.cjs / build-html.cjs / frontend-files.cjs — build the standalone legacy app
├── test/            # Legacy engine unit test + Playwright browser specs (standalone app)
└── docs/            # ARCHITECTURE.md, MIGRATION.md, stage reports, TESTING.md, RELEASE_HANDOFF.md
```

Two applications coexist in this repo:
1. **Native app** (`frontend/` + `backend/`) — what `npm run dev` / `npm start` boot. This is the
   maintained, user-facing app.
2. **Standalone/legacy app** (root `app.js`, `server.js`, `client/**`, `templates/**`, `styles/**`)
   — a separate vanilla-JS build (`npm run build:legacy`) kept for its Playwright regression suite
   and as a reference implementation. It is not imported by the native app.

### 2.2 Frontend (`frontend/`)

- **React 19 + TypeScript**, strict mode, `allowJs:false` (`frontend/tsconfig.app.json`).
- **Vite 7** for dev server/build (`vite.config.ts`), proxies `/api` and `/socket.io` to the
  backend on port 8000 during development.
- **React Router 7** (`react-router-dom`) — `main.tsx` mounts
  `BrowserRouter → SessionProvider → App → NativeScreens`.
- **socket.io-client** for realtime game/session updates.
- **Vitest** + **jsdom** for frontend unit tests.
- Phase progress is themed by `components/PhaseMosaic.tsx` + `components/mosaicPuzzle.ts`: a "MOSAIC" artwork cut into one jigsaw piece per phase that assembles in the background (centre piece arrives at Final Results).
- Feature folders under `src/`: `collaboration/` (shared graph construction), `puzzle/` (private
  board, canvas, viewport/zoom, drag interactions — each argument card exists once (it leaves the Arguments column when used and moves rather than copies between slots), cards float freely on the board, can carry
  several connection arrows, and drag back to the Arguments column to leave; drop rules live in
  `puzzle/drop.ts` and `puzzle/model.ts`, shared with `collaboration/`), `submissions/` (comparison lenses: graph,
  event, source), `discussion/` (chat/corrections), `results/` (score presentation), `state/`
  (session + workspace state), `services/` (`api.ts` REST client, `realtime.ts` socket lifecycle),
  `hooks/`, `components/` (navigation, workspace chrome, auth screen).
- `@mosaic/shared` supplies cross-cutting TS types/contracts consumed here and in the backend.

### 2.3 Backend (`backend/`)

- **Express 5** (TypeScript) app (`src/app.ts`) with `helmet`, `cors`, JSON body parsing, static
  serving.
- **Socket.IO 4** server (`src/sockets/game.ts`) — game rooms, presence, `graph:update` /
  `graph:recover` events.
- **Prisma 6** ORM (`prisma/schema.prisma`) targeting PostgreSQL — optional; schema models
  (User/AuthSession/GameSession/Team/TeamMembership/GraphSubmission/LensReview) exist but are not
  yet the live gameplay store.
- **Persistence** defaults to a JSON file (`src/services/store.ts`, `data/game_store.json`) behind
  a single-writer async queue with atomic rename; Prisma is an opt-in alternate driver
  (`PERSISTENCE_DRIVER` env var) that currently upserts the same JSON blob into a single
  `LegacyStore` row rather than normalized tables.
- **Game rules authority**: `src/services/legacy-engine.ts` wraps the untouched legacy
  `game_engine.js`, which itself requires the legacy JS domain modules in `backend/domain/`
  (`scoring.js`, `construction-history.js`, `connection-evidence.js`, `semantic-arguments.js`) and
  the ZIP import helper (`backend/imports/zip.js`). Access control, roles, phases, proposals, turn
  sequencing, discussion, corrections and scoring all live here — the TypeScript layer is a
  transport shell around it, not a reimplementation.
- **zod** for request validation; **dotenv** for config (`src/config/env.ts`).
- **Vitest** + **supertest** + `socket.io-client` for backend API/socket tests (`src/app.test.ts`).

### 2.4 Shared package (`shared/`)

`@mosaic/shared` is a tiny TypeScript-only workspace (`types/index.ts`) compiled with `tsc` and
consumed by both `frontend` and `backend` via the npm workspaces `file:` linking, keeping
request/response and domain contracts in one place.

### 2.5 Build/dev tooling

- **npm workspaces** (root `package.json`) wire `frontend`, `backend`, `shared` together.
- `npm run dev` → `concurrently` runs backend (`tsx watch`) and frontend (`vite`) together.
- `npm run build` → builds `shared` → `frontend` (tsc + vite build) → `backend` (tsc).
- `npm run build:legacy` → separate esbuild-free Node script (`scripts/build.cjs`) that bundles the
  standalone legacy app into its own `dist/`.
- **Playwright** (`@playwright/test`) drives browser specs in `test/browser/**`, but against the
  standalone legacy app (via `server.js`), not the native React app.
- Node version pinned via `.nvmrc`; `engines.node >= 20`.

### 2.6 Legacy/standalone surface

The pre-React implementation (root-level `app.js`, `server.js`, `multiplayer.js`, `client/**`,
`templates/**`, `styles/**`, plus the frozen copy in `legacy/`) is intentionally retained:
- It has its own Node HTTP server (`http/server.py` is unrelated — a separate Python module, not
  part of either app's request path; verify before assuming it's live).
- It still owns the Playwright regression suite in `test/browser/`.
- Some of its files (`game_engine.js`, `backend/domain/*.js`, `backend/imports/zip.js`,
  `styles.css`/`styles/`, `client/puzzle/scoring.js`) are **shared/active** — imported by the
  native backend or copied verbatim by `frontend/scripts/sync-assets.mjs`. The rest is a dependency
  tree kept alive only for the standalone app and should not be deleted without checking
  `docs/ARCHITECTURE.md`'s retained-files table first.

### 2.7 Game phases and badges

The legacy JS rules engine (`game_engine.js`) drives six phases per game, stored on `game.phase`:
`setup → initial_proposals → collaborative_construction → scoring_discussion → corrections →
final_results`. The teacher advances phases via `setGamePhase`; each transition seeds the data the
next phase needs:

| Phase | What happens | Key engine entry points |
| --- | --- | --- |
| `scoring_discussion` | Shared graph is scored against the gold graph; every edge is classified (`correct`/`incorrect`/`reversed`/`wrongly_labeled`) and missing gold edges are listed. The frontend (`results/ResultsGraph.tsx`) colors edges correct/incorrect and `discussion/DiscussionPanel.tsx` ranks events by issue count for guided discussion. | `scoreGameGraph`, `initializeDiscussion`, `updateDiscussionFocus` |
| `corrections` | Students revisit the shared graph turn-by-turn, pick a fix from teacher- or auto-generated multiple-choice correction options, and need approval from every node owner affected before it applies. | `defaultCorrectionChoicesForScore`, `submitCorrection`, `approveCorrection`, `applyCorrection` |
| `final_results` | Final graph is rescored, correction points and hint penalties are tallied into a team score, and per-player participation plus badge awards are computed. | `buildFinalResults` |

**Badges and strength profiles** (`backend/domain/badges.js`, required by `game_engine.js`) are
computed once per game at the `final_results` transition. Badges reward *quality*, judged against
the answer key (`game.goldEdges`) where one exists, and use thresholds — any number of students can
earn each one:

| Badge | Awarded for | Signal used |
| --- | --- | --- |
| 📖 Sharp Reader | Initial proposal F1 ≥ 70% | student's latest `game.proposals` entry, scored with `scoreGameGraph` |
| 🔍 Evidence Detective | ≥ 80% of proposal connections cite story evidence, ≥ 60% of those correct | `proposal.metadata.puzzleProgress.evidence` (evidence-enabled games only) |
| 🧱 Master Builder | ≥ 60% of shared-board moves match the answer key | `game.constructionMoveLog` (undone moves excluded) |
| 🛠️ Fixer | ≥ 1 correct correction, ≥ half of their corrections correct | `game.corrections` (`correction.correct`, `scoreAwarded`) |
| 🧠 Independent Thinker | ≥ 1 correct correction and no hints | `game.corrections[].hintUsed`, `participation.hintsUsed` |
| 🤝 Team Player | Active in ≥ 3 of 4 stages, plus an approval or all 4 stages | participation counters, move log, discussion chat |
| 💬 Discussion Leader | ≥ 3 discussion messages, or led the discussion and took part | `game.chat` (`phase === "scoring_discussion"`), `participation.discussionsLed` |

Tracking added for this: `game.constructionMoveLog` (full capped move log written by
`construction-history.js` `recordTurn`; `collaborativeRecentMoves` keeps only 10),
`correction.correct` (set in `applyCorrection`), and `participation.discussionsLed`
(`noteDiscussionLeader`). Games recorded before these fields existed fall back gracefully.

`buildFinalResults` returns `finalResults.badges` (per badge: label, icon, description, criteria,
winners) and, per student in `finalResults.individualParticipation[]`, `badges` (earned, with a
personal `detail` line) and `profile` (`strength`, `tip` — the weakest measured area — and 0–1
`areas`). The frontend only renders this server-computed data, consistent with the rule that no
scoring/award logic lives in React: `results/ResultsPanel.tsx` shows students a "Your game report"
card (`MyStrengths`) and teachers a class strengths table (`ClassStrengths`) plus the badge board;
`components/PhaseMosaic.tsx` reveals a student's badges in the final MOSAIC completion moment.

### 2.8 Known architectural caveats (see `docs/ARCHITECTURE.md` for authoritative detail)

- Not all gameplay writes are realtime; REST is primary, Socket.IO accelerates refresh/recovery.
- Prisma persistence is schema-ready but not a normalized live store yet.
- `docs/FRONTEND_STAGE_12.md` documents open security/release blockers (e.g. socket graph:update
  broadcast exposing private progress) — check before any production deployment work.

---

## 3. Update checklist

When making a change, update this file if it affects:
- [ ] A dependency/framework added, removed, or majorly upgraded (check `package.json` files)
- [ ] A new top-level directory or workspace
- [ ] A responsibility moving between `frontend/`, `backend/`, `shared/`, or the legacy app
- [ ] The persistence model (JSON ↔ Prisma/PostgreSQL)
- [ ] The build/dev tooling or scripts

Bump the "Last reviewed" line at the top with the date and current commit short-hash.
