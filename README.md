# MOSAIC Game

The active game uses native React + TypeScript screens/graphs, Express + TypeScript transport, Socket.IO notifications/recovery and default JSON persistence. Existing JavaScript domain/scoring/import modules remain authoritative on the backend. The separate standalone application/checker and `legacy/` snapshot are retained.

The frontend migration is complete for active screens. **An unrestricted production release is blocked by the security and operational findings in [Stage 12](docs/FRONTEND_STAGE_12.md).** Passing local browser tests does not certify classroom capacity, physical Safari/trackpad behavior or deployment security.

## Local setup

Use the pinned Node version (verified on macOS ARM64); PostgreSQL and Docker are optional.

```bash
nvm install
nvm use
npm ci
npm run db:generate
npm run dev
```

Open <http://localhost:5173>. Vite proxies `/api` and `/socket.io` to port 8000. The predev scripts build shared types, generate Prisma Client and generate native shared assets; no manual legacy build is needed.

For the built application:

```bash
PERSISTENCE_DRIVER=json npm start
```

Open <http://localhost:8000>. `prestart` runs the shared/frontend/backend build, including Prisma generation. Default data is `data/game_store.json`; do not reset or replace it. Test instructions in [TESTING](docs/TESTING.md) use isolated stores.

Sample accounts on a newly seeded store: teacher/teacher123 and maya, liam, noah/student123; sample code RIVER7. These are development defaults, not safe public deployment credentials.

## Commands

```bash
npm run build           # shared types, native React assets/bundle, backend/client generation
npm test                # engine + backend API/Socket.IO + frontend unit tests
npm run test:browser    # retained STANDALONE Chromium suite, not the native React suite
npm run build:legacy    # separate legacy/standalone root dist build
npm run db:generate     # Prisma Client; no live database required
npm run db:migrate      # prisma migrate dev: development PostgreSQL only
npm run db:push         # development schema sync; not a data-normalization command
```

Native release suites are local/ignored under `test/migration-stage12/`; they are not yet a durable clean-checkout CI artifact. Preserve and review them before a release commit. See [testing](docs/TESTING.md) for exact commands and limitations.

## Technical handoff

- [Current architecture and retained JavaScript](docs/ARCHITECTURE.md)
- [Environment, operations and macOS manual checklist](docs/RELEASE_HANDOFF.md)
- [Stage 12 evidence and readiness classifications](docs/FRONTEND_STAGE_12.md)
- [Git inventory and proposed commit strategy](docs/GIT_HANDOFF_STAGE_12.md)
- [Historical migration summary](docs/MIGRATION.md)

Optional PostgreSQL currently stores the full game representation in Prisma `LegacyStore.data`; normalized tables are schema targets, not active normalized gameplay persistence. See the handoff before enabling it. No database/server infrastructure is required for local JSON mode.
