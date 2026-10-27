# Verification report

Validated in the current workspace (the project supports Node 20+):

- `npm run build`: pass. Builds the established client, shared TypeScript package, React/Vite production bundle and Express TypeScript server.
- `npm test`: pass.
  - 21 established engine/import tests
  - Express authentication, invalid-input, and phase-private graph view tests
- Socket.IO test with three simulated students joining the same authorized room, applying an authoritative move, rejecting a stale revision, and recovering current state
- Atomic local JSON persistence without PostgreSQL
  - React compatibility-shell DOM/asset test
- `prisma validate`: pass for `backend/prisma/schema.prisma`.
- `docker compose config`: pass.

The default local server no longer requires the unavailable Docker socket. The optional PostgreSQL container still could not be started in this restricted environment; verify that deployment mode on a Docker-enabled host.

`npm run test:browser` was rerun outside the restricted sandbox so Chromium could execute: 30 passed and 19 failed in 9.1 minutes. Passing coverage includes authentication/session expiry, navigation, refresh/recovery, shared construction, turn locking, cross-client updates, undo/reset, scoring, discussion/chat, corrections/results, board gestures, and the stabilization cases. Traces and screenshots are retained under ignored `test-results/`.

The failing baseline is concentrated in puzzle submission/attribution setup, lens geometry, and remote-focus assertions. Several attribution failures are downstream of the initial puzzle submission not completing; the suite also reproduces the explicitly documented zero-sized results-arrow defect. These failures were not weakened, skipped, or silently reclassified as passing.

## Manual browser checklist

1. Log in as teacher and three students in separate browser contexts.
2. Join `RIVER7`; confirm initial work is private.
3. Drag events and arguments, connect labels, refresh, and confirm private progress recovery.
4. Submit all individual graphs; enter collaborative phase and compare submissions with each lens.
5. Make one collaborative move per student, test stale-tab conflict recovery and reconnect a client.
6. Advance through scoring, discussion, corrections and final results; compare counts with the established app.
7. Import a representative SIM ZIP and verify text, images, events, arguments and graph scoring.

Run `npm run test:browser` for the existing Chromium suite. The application server now starts in local JSON mode without PostgreSQL.
