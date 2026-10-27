# MOSAIC GAME

MOSAIC is an educational multiplayer graph-puzzle game with a React + TypeScript frontend, an Express + TypeScript backend, durable local JSON storage, optional PostgreSQL/Prisma persistence, and Socket.IO collaboration.

The migration is deliberately incremental. The proven puzzle renderer, graph geometry, lens comparisons, ZIP importer, scoring rules, and phase engine remain in place behind typed adapters. The original working source is preserved in `legacy/`; new work lives in `frontend/`, `backend/`, and `shared/`.

## Local setup

Requirements: Node.js 20+ and npm. Docker is not required for local play.

```bash
npm install
npm start
```

Open `http://localhost:8000`. The first start builds the application automatically, and game data is saved to `data/game_store.json`.

For frontend/backend development with automatic reload:

```bash
npm run dev
```

Open `http://localhost:5173`; Vite proxies API and Socket.IO traffic to `http://localhost:8000`.

Sample accounts are `teacher / teacher123` and `maya`, `liam`, or `noah / student123`. The sample join code is `RIVER7`.

## Commands

```bash
npm run dev             # React/Vite and Express/Socket.IO
npm start               # build and run locally at localhost:8000
npm run build           # legacy assets, shared types, frontend, backend
npm test                # legacy engine + backend + frontend tests
npm run test:browser    # Playwright browser regression suite
npm run db:generate     # generate Prisma client
npm run db:migrate      # apply the checked-in PostgreSQL migration
npm run db:push         # development-only schema synchronization
```

Local mode uses atomic JSON-file persistence and needs no separate database process. To use PostgreSQL instead, copy `backend/.env.example` to `backend/.env`, set `PERSISTENCE_DRIVER=postgres` and `DATABASE_URL`, start PostgreSQL, then run `npm run db:migrate`. PostgreSQL imports `data/game_store.json` only when it has no compatibility state and `IMPORT_LEGACY_STORE=true`.

## Architecture

- `frontend/`: React 19, TypeScript, Vite, React Router. `LegacyGameHost` mounts the exact established HTML/CSS/game modules; named React component boundaries make later feature-by-feature conversion possible without a big-bang rewrite.
- `backend/`: Express API, authorization middleware, local JSON and Prisma repositories, Socket.IO rooms and authoritative revision checks. Existing domain rules are called through a compatibility service.
- `shared/types/`: shared graph, phase, API acknowledgment, and Socket.IO contracts.
- `backend/prisma/`: normalized users, sessions, games, teams, memberships, submissions and lens reviews, plus a lossless `LegacyStore` migration bridge.
- `legacy/`: recoverable snapshot of the pre-migration source at migration start.
- `docs/`: architecture, migration decisions, verification and known limitations.

Detailed notes: [architecture](docs/ARCHITECTURE.md), [migration summary](docs/MIGRATION.md), and [test report](docs/TESTING.md).

## Data and security

Passwords continue to use the established salted PBKDF2 records, bearer tokens are random and stored only as SHA-256 hashes, and sessions expire after seven days. All game reads/mutations pass through server-side membership, role, phase, ownership, and turn checks. Individual work uses per-user state and its contents are never emitted through collaborative Socket.IO events. Registration no longer resets an existing account's password.

Set `FRONTEND_ORIGIN` to the allowed browser origin(s) in production and terminate TLS at a reverse proxy. Replace the included sample credentials before deployment.
