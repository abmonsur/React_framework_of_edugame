# Release operations and manual verification handoff

Read [Stage 12](FRONTEND_STAGE_12.md) before deploying. This is a local setup/runbook and an audit, not approval for public production use. The active entry is React/Express; the standalone server is a separate application.

## Setup and local use

From the repository root, use `.nvmrc` (Node 22.23.4 was verified on macOS ARM64):

```bash
nvm install
nvm use
npm ci
npm run db:generate
npm run dev
```

Open `http://localhost:5173`. Keep backend port 8000 for the checked-in Vite proxy. For a built local run, stop dev first, then:

```bash
PERSISTENCE_DRIVER=json npm start
```

Open `http://localhost:8000`. `npm start` includes a full build through prestart. `npm run build` can be run separately. Prisma generation needs native engine execution but no live PostgreSQL connection. A clean dependency install was not performed in Stage 12; the checked-in scripts were exercised with installed dependencies. Do not infer pristine-machine install validation from this run.

The root package engines range (`>=20`) is broader than installed Vite 7.3.7 / jsdom 27.4.0 requirements (Node 20.19+ or compatible 22.12+ branches). Use the pinned Node 22.23.4; arbitrary Node 20/21/early-22 versions are not certified. No package-version or engines edit was made.

The default real store is `data/game_store.json`; do not delete/reset it. For disposable testing, use a distinct absolute path and disable legacy import:

```bash
PERSISTENCE_DRIVER=json IMPORT_LEGACY_STORE=false LOCAL_STORE_PATH=/private/tmp/mosaic-manual-stage12.json npm run dev
# OR, after stopping dev:
PERSISTENCE_DRIVER=json IMPORT_LEGACY_STORE=false LOCAL_STORE_PATH=/private/tmp/mosaic-manual-stage12.json npm start
```

Choose a new path for a fresh run; reusing it intentionally recovers that test store. IMPORT_LEGACY_STORE=false prevents importing real data, but **does not disable sample-account seeding on an empty repository**. Test-only store paths must never be configured as a real deployment store.

If Prisma hangs or a macOS engine is killed, record Node/architecture, `npm ls prisma @prisma/client`, `npm run db:generate`, the engine's `--version` exit status, `xattr -l` and `codesign --verify --verbose=4` for the exact binary, and relevant Console/crash logs. Successful signing alone does not prove the engine can execute. Do not remove macOS security controls or delete dependencies to guess at a cause. Stage 12's verified macOS execution does not diagnose a different Mac's kill event.

## Environment reference

Backend loads `dotenv/config`; workspace commands run from backend/, so use `backend/.env` or inherited environment variables. It is ignored and must not contain committed secrets. `readEnvironment` in `backend/src/config/env.ts` is authoritative.

| Variable | Default / interpretation | Deployment consideration |
| --- | --- | --- |
| NODE_ENV | development; development/test/production accepted | Set production explicitly. This does not turn off sample routes/seeding or add security policies |
| PORT | 8000; integer 1–65535 | Native server does not accept 0. Vite proxy stays 8000 if this changes; Node listen binds default interfaces |
| FRONTEND_ORIGIN | http://localhost:5173; comma-separated | Set exact deployed origin. Express trims values, Socket.IO currently does not; avoid spaces. CORS is not authentication or access control for non-browser clients |
| PERSISTENCE_DRIVER | json; json/postgres | JSON is single-process. Selecting postgres does not normalize the domain or make multi-instance caches consistent |
| LOCAL_STORE_PATH | root-relative data/game_store.json | Resolve against projectRoot; use a persistent writable volume and appropriate permissions |
| DATABASE_URL | unset; required for postgres | Supply secret only in environment. Stage 12 did not verify a live PostgreSQL deployment |
| IMPORT_LEGACY_STORE | string true by default; only exact true enables | On empty destination, optionally imports a JSON source then seeds missing demo state. Existing destination is loaded first |
| LEGACY_STORE_PATH | root data/game_store.json | Read only when destination is empty and import enabled. Review source/target explicitly; no automatic merge/normalization |

`GAME_STORE_PATH` belongs to retained `server.js` standalone fixtures, not the native Express store. `MOSAIC_URL`, `MOSAIC_BROWSER`, `MOSAIC_ARTIFACTS` are local test-runner variables, not product configuration.

## Build, assets and serving

- Root build orders shared → native frontend → backend; backend prebuild generates Prisma Client. Frontend predev/prebuild copies styles/logo and a verbatim isolated standalone scoring factory. Native startup does not build or initialize app.js/multiplayer.js/legacy templates.
- Vite base is `/`; React BrowserRouter assumes root hosting. A subpath deployment needs a deliberate base/router/proxy plan, not a guessed environment variable. Vite has no strictPort; stop conflicting processes rather than assume 5173 was selected.
- Express serves `frontend/dist` then SPA fallback, including deep links. Authenticated unknown API paths and missing assets can fall through to a 200 HTML document rather than a JSON/404 error. Test this explicitly when adding observability/health checks.
- `/api/health` reports process health/configuration, not successful durable writes, usable database, backup health or a release identity. Express disables x-powered-by and adds Helmet, but CSP and COEP are explicitly disabled.
- Client requests are same-origin; Socket.IO tries websocket/polling and reconnects. Reverse proxy must support HTTP upgrade, fallback transport, request size and suitable idle timeouts. No reverse proxy/TLS deployment was verified.
- A deployment artifact must retain root `game_engine.js`, `backend/domain/**` and `backend/imports/zip.js` plus their runtime dependencies, alongside backend/dist and frontend/dist. `services/legacy-engine.ts` resolves those JS paths from projectRoot; shipping backend/dist alone is insufficient. Generate Prisma Client for the actual deployment platform; a copied macOS artifact is not verified on Linux/Windows.
- `npm start` builds with development tools present. Deploying with only production dependencies before building will not satisfy this pipeline. An artifact/image strategy and writable volume ownership remain operational decisions.

## Confirmed security blockers; no policy/contract changes applied

1. `backend/src/sockets/game.ts` authenticates only the handshake, then retains socket.data.user. An isolated probe logged out the bearer token through the engine and an existing connection still succeeded at graph:recover. Native logout disconnects its own socket, but that is not server-side revocation.
2. graph:update emits the actor's entire returned GameView to game:<id>. `game_engine.js:getGameView` includes that user's private puzzleProgress even in collaboration. A second member (also already logged out in the probe) received a unique unsubmitted marker. Native React ignores raw GameView payloads; wire disclosure remains. Decide and approve server-safe event projection/revalidation/room-eviction changes, then add negative tests before deployment.
3. Empty stores seed public sample credentials, `/api/sample` advertises them, and native login UI prints them. Open registration accepts caller-selected teacher role. There is no production-only sample disable/invitation/rate-limit policy. Replacing existing passwords alone does not remove public defaults from future empty-store creation or UI. Product/deployment policy must be explicitly approved.
4. ZIP raw requests allow 100mb compressed input; `backend/imports/zip.js:parseZipEntries` synchronously inflates each entry without a decompressed total/ratio limit. The parser runs before engine import teacher/game authorization. No disk extraction was found (not a demonstrated filesystem traversal exploit), but authenticated resource exhaustion is a concrete risk. Archive bounds/CRC/large malformed input controls are not exhaustively validated.

Additional audit risks: raw 500 error.message may expose details; no auth rate limiter or structured access/audit logging was found; HTTP transport is not TLS; bearer tokens live in sessionStorage; active socket membership is not continuously revalidated; repeated game:join increments presence counts even when already joined; ETag game read short-circuits 304 before per-game authorization; full-store global revisions invalidate unrelated views; multi-instance JSON/Prisma in-memory state is not coordinated. These are existing backend concerns, not changes to scoring or frontend migration.

## Persistence, backups and optional PostgreSQL

JSON snapshots are queued and atomically renamed within one process. Engine mutations occur before awaited persistence; no rollback was found if a write fails (source inference, not a disk-full test). No disk-full recovery, power-loss fsync guarantee, encrypted backups, restore drill, retention policy, monitoring/rotation or multi-process writer coordination was certified. Back up through an approved operational method, test restoring to a different store path, and retain the source file before any future migration. Do not point two native processes at the same JSON path.

Prisma currently uses only LegacyStore.data plus revision. Normalized schema creation is not normalized integration. With a provisioned PostgreSQL instance and approved backup/rollback plan, generate the client and apply reviewed checked-in migrations via `prisma migrate deploy --schema backend/prisma/schema.prisma` from the repository root. The convenience `npm run db:migrate` is `prisma migrate dev`, not a production migration command. This deploy command was documented, not executed against a live database. Do not use db:push as a production migration strategy. A database connection, initial import, restore drill and domain/table normalization remain unverified/separate work.

## Physical macOS checklist — all NOT PERFORMED

Automated wheel/mouse/keyboard/WebKit tests are not human hardware verification. Record tester, date, OS, browser version, device, puzzle size, zoom percentage, expected/actual behavior and errors for every item.

| Check | Procedure / expected observation | Human status |
| --- | --- | --- |
| Physical trackpad pinch | Pinch private/shared/submitted/lens/results surfaces; zoom smoothly, preserve fit/max contract and independent viewports | NOT PERFORMED |
| Ctrl/Cmd-wheel | Test both modifier variants with a physical mouse/trackpad; zoom rather than page scroll where supported, no browser/page competition | NOT PERFORMED |
| Pointer anchoring | Zoom over a recognizable node at fit/intermediate/max; graph point stays beneath pointer except scroll-boundary clamping | NOT PERFORMED |
| Two-finger scroll | Scroll board and page in each graph view; correct axis, no unwanted zoom or trapped page | NOT PERFORMED |
| Drag while scrolling | Move card across a long board while scrolling; release matches visible slot, no duplicate gesture or stale preview | NOT PERFORMED |
| Connections at zoom levels | Connect/disconnect at 0/50/100%, including long curves; endpoints and arrows stay attached | NOT PERFORMED |
| Resize during interaction | Resize while card/connector/pan held; baseline stable until release, Escape/cancel restores usable state | NOT PERFORMED |
| View navigation | Switch private/shared/submitted/lenses/results, Home/My Games, Back and refresh; independent zoom, draft and scroll recover | NOT PERFORMED |

Also perform real Safari (not merely Playwright WebKit), VoiceOver and keyboard-only full-game checks, reduced/large text and contrast review with representative images/content. Stage 12 automation does not certify WCAG conformance.

## Release and classroom gate

Agree on student count, simultaneous games, bundle sizes/images, network/latency, server hardware and recovery/availability expectations. Run multiple physical clients over representative LAN with reconnects and a lesson-length soak, instrument queue/write latency, server CPU/memory and per-client percentiles, and rehearse backup/restart/restore. Five active automated students on one Mac and deterministic 60-event tests do not certify a full classroom.

Resolve security blockers under approved backend scope; review retained standalone defects/support expectations; preserve/version the local release tests under an approved CI plan; perform hardware/accessibility and operational checks. No infrastructure, schema or rule changes were made in Stage 12. No public deployment, commit or push was performed.
