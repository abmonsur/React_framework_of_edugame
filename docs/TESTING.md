# Verification instructions

[FRONTEND_STAGE_12.md](FRONTEND_STAGE_12.md) records the fresh release results, failures and artifact locations. Do not combine standalone test cases, native script check groups and unit cases into one pass rate. [RELEASE_HANDOFF.md](RELEASE_HANDOFF.md) covers hardware and operational checks not established by automation.

## Existing versioned tests

Select the pinned Node version, install dependencies as described in README, then:

```bash
npm test
DATABASE_URL=postgresql://mosaic:unused@localhost:5432/mosaic ./node_modules/.bin/prisma validate --schema backend/prisma/schema.prisma
```

`npm test` runs 21 JS engine tests, 4 backend Vitest cases (including three authenticated Socket.IO students, authoritative revision conflict and recovery), and 1 frontend parser case. The last case deliberately retains a historical markup parser; it is not evidence that production mounts LegacyGameHost. Backend tests use memory/temp JSON. Prisma validation checks schema syntax without connecting to PostgreSQL; it is not a database integration test.

```bash
npm run test:browser -- --output=/private/tmp/mosaic-standalone-artifacts
```

This builds root `dist/` with `build:legacy` and runs 49 retained standalone Chromium Playwright cases using per-test random-port `server.js` and fresh `GAME_STORE_PATH`. It does **not** test the active React implementation. Original assertions remain intact. See Stage 12 for the baseline 19-failure classification and the separately verified submission-acknowledgment fix. Do not use real store paths in browser fixtures.

## Local native migration suites (ignored; preserve before handoff)

The existing `.gitignore` ignores untracked `test/` files; versioned original tests are still tracked. `test/migration-stage10`, stage11 and stage12 are local files, not reproducible from a clean checkout until separately approved/versioned. No Stage 12 test was force-added or hidden in an application import.

```bash
./node_modules/.bin/vitest run --config test/migration-stage10/vitest.config.ts
node test/migration-stage12/run.cjs
node test/migration-stage12/run.cjs --production
MOSAIC_BROWSER=firefox node test/migration-stage12/run.cjs
MOSAIC_BROWSER=firefox node test/migration-stage12/run.cjs --production
MOSAIC_BROWSER=webkit node test/migration-stage12/run.cjs
MOSAIC_BROWSER=webkit node test/migration-stage12/run.cjs --production
```

Install browser executables without changing package versions:

```bash
./node_modules/.bin/playwright install chromium firefox webkit
```

Stage 12 installed Firefox/WebKit into the user Playwright cache; package manifests/lockfile were unchanged. Executables may need the host's network/security approval. Browser installation and tests were actually run on macOS ARM64; automated WebKit is not physical Safari verification.

The runner refuses occupied ports 5173/8000, creates a fresh temp directory/store, starts `npm run dev` or `npm start` with `PERSISTENCE_DRIVER=json IMPORT_LEGACY_STORE=false LOCAL_STORE_PATH=<temp>`, then stops only its own process group. Artifact directory is printed first; it contains server/scenario logs and summary.json. Never run two copies on those same ports simultaneously. Inspect summary.json and logs, not just the driver's last exit code.

Stage 12 reuses all 20 Stage 11 native scenarios and adds keyboard-connectors. Its baseline copies retain existing assertions, with the browser engine selected explicitly and the fixture import resolved to the original Stage 10 helper. The local private-board copy additionally captures the actual pointerId instead of assuming Chromium’s 1; Firefox was measured as 0. All cancellation assertions remain. Its accessibility copy uses genuine Shift-Tab/Tab and an additional focus assertion before the original visibility check: Firefox programmatic focus plus Enter kept focus but did not match :focus-visible. Failed attempts are preserved in Stage 12. Stage 11's session copy handles the already-documented poll-versus-Refresh expiry race while retaining the 401/auth-screen/socket cleanup assertions. Stage 10 originals are unchanged. Newer scenarios use the selected browser in helpers.cjs. No Firefox/WebKit run is silently implemented as Chromium.

Chromium includes all 21 scripts (321 named check groups). Firefox/WebKit select all non-stress scenarios (20 scripts); the one stress script has Chromium CDP-only heap/DOM counters and is excluded explicitly, not claimed as passing in other engines. Geometry/gesture/lens/collaboration/lifecycle/responsive checks remain included. Specific failed runs or incomplete check groups are reported separately in Stage 12.

Coverage spans login/registration/session expiry, routes/deep links, errors/abort/stale requests, room lifecycle, private drag/drop/connect/cancel, independent zoom/pan/fit, submitted graphs, Graph/Event/Source lenses and All Submissions, collaboration/turns/undo/reset, chat/discussion/correction approvals, server scoring/Results, narrow layouts, dirty draft recovery and rapid navigation. The keyboard scenario uses actual Tab traversal between relation and target, Enter/Space, Escape and server submit synchronization. Hardware pinch, real Safari, VoiceOver and classroom load remain manual/unverified.

## Security, load and artifacts

Stage 12's isolated in-memory diagnostic reproduced revoked connected-socket recovery and broadcast of actor-private progress. These are **failures of security expectations**, not positive functional passes. No backend contract changes or new public endpoints were introduced to suppress them. Preserve the local probe and negative-test requirements before future approved security work.

Performance numbers are local observations from deterministic fixtures, not SLOs, throughput certification or multi-machine classroom evidence. Avoid comparing concurrent browser runs' stress timings as if they were controlled benchmarks. Keep screenshots/traces/stores outside release commits and sanitize any artifact before sharing. Ephemeral /private/tmp paths are local evidence, not durable CI artifacts.
