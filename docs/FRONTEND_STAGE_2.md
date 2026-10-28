# React foundation and development boot (Stage 2)

> Historical Stage 2 report. Stage 3 transfers authentication and screen ownership
> to React; see [Stage 3](FRONTEND_STAGE_3.md) for the current boundary and verification.

## Ownership during the transition

The legacy forms/controller still perform authentication restoration and own
gameplay state. `SessionProvider` exposes a subscribed React projection and
delegates auth actions to that same controller. It does not start a second
`/me` restoration loop, poll storage, or maintain a second game controller.

`window.mosaicReactBridge` is a temporary adapter for session snapshots,
navigation, API requests, and controller commands. All React-hosted REST calls
use the same-origin `ApiClient`; the unhosted legacy entry retains its existing
transport. Credentials remain in per-tab session storage. No backend contracts,
permissions, persistence, or scoring rules were changed.

`useSession`/`useAuth` expose auth, the server snapshot, pending/error state, and
typed API services. Detailed types for opaque feature payloads will accompany
their native screens; the interfaces are not runtime response validators.

## Boot and routing

Run `nvm use`, install dependencies, then `npm run dev`. Root `predev` prepares
shared types and Prisma Client (generation needs no database connection).
Frontend asset synchronization builds its own source assets before copying
them, so an absent `dist` or `frontend/public/legacy` is supported.

Vite proxies `/api` and `/socket.io` from port 5173 to the backend on port 8000.
The production path remains `PERSISTENCE_DRIVER=json npm start` on port 8000.

The host fetches the HTML shell and loads a native `<script type="module">`.
It never imports a public asset through Vite's source-module pipeline. A single
document-lifetime DOM island/bootstrap promise prevents repeated runtime
initialization. React route changes leave this island mounted.

Routes are `/`, `/games`, and `/games/:gameId`. Existing navigation publishes
URL changes; browser navigation calls the same existing view/game commands.
Authenticated game deep links restore through the authorized game API. Invalid
routes normalize to Home. These are compatibility routes, not migrated screens.

## Requests, drafts, and sockets

The API client supports bearer tokens, ETags/304, JSON and binary ZIP bodies,
AbortSignals, intentional read cancellation, and a 20-second request timeout.
Writes are never automatically retried. Cancelling a timed-out write does not
undo a mutation the server may already have accepted.

The controller cancels superseded game reads and rejects stale responses. Every
same-phase game refresh uses the existing puzzle draft-preservation guard.
Authoritative phase changes continue to use the existing phase renderer. The
React projection does not replace board drafts, selection, zoom, or scroll.

There is one gameplay Socket.IO owner in `SessionProvider`. Its effect removes
all installed listeners and disconnects on identity change/unmount/logout. Room
changes leave the previous room; every reconnect rejoins and acknowledges
`graph:recover`. Recovery then requests the caller's REST projection through the
existing guarded renderer. Room-wide graph payloads are not applied directly.
Notifications are coalesced; the existing three-second polling is retained as
fallback. Room/recovery failures surface in React session state.

Legacy document listeners remain document-lifetime until their feature is
migrated. The compatibility island is initialized once; it is not a general
mount/unmount API for legacy controllers.

## Stage 10 removal checklist

Only after native screen, board, graph, lens, and workflow parity is verified:

1. Replace `LegacyGameHost` with the native route screens.
2. Replace adapter-published snapshots with React-owned auth/session state;
   keep one API client and one realtime owner.
3. Remove `legacy-loader.ts` and `window.mosaicReactBridge` hooks/commands from
   the old entries, auth, API, session, and navigation modules.
4. Remove frontend asset synchronization and obsolete gameplay scripts.
5. Move still-used CSS, images, and other shared assets to explicit frontend
   ownership before removing their compatibility copies.

Keep backend engine/import modules and stored data. They are independent of
frontend compatibility removal.

## Verification

Use isolated JSON stores for smoke tests. Verify both startup modes, teacher and
student sessions, Home/My Games/browser Back, deep-link restoration, one gameplay
socket per tab, reconnect/rejoin/recovery, logout cleanup, imported board loading,
and retention of active drafts during incoming server changes.

The existing browser fixtures still launch the old HTTP server. Their results
alone do not certify the React/Express application. Stage 2 browser checks must
target the actual Vite/Express and built Express endpoints. Temporary tests must
remain outside tracked source.

## Recorded verification (2026-10-27)

Verified on macOS ARM64 with Node 22.23.4 and Prisma 6.19.3:

- `npm run dev`: Vite on 5173, Express on 8000; missing generated legacy
  assets were also exercised in the isolated staging copy.
- `npm run build` and `PERSISTENCE_DRIVER=json npm start`: successful.
- Existing unit/integration tests: 26 passed, zero failed.
- Additional temporary API/socket/boot tests: 12 passed, zero failed.
- Selected existing legacy browser tests: three passed, zero failed.
- Actual React/Express browser scenarios: 14 passed in development and 14 in
  production, with no uncaught page errors. Includes auth/restoration, routes,
  reconnect/rejoin/recovery, imports/placement, draft/viewport preservation,
  incoming updates during an active drag, logout and session expiry.

Browser verification exposed and fixed a rapid Back-navigation race and an early
login click before legacy handlers were bound. The island is inert until both
script load and controller/session readiness complete.

All browser/API smoke data used disposable JSON stores. The existing game-store
checksum was unchanged. Temporary tests are outside the tracked checkout. The
full 49-case legacy browser suite and complete gameplay/visual parity were not
certified by this stage; optional PostgreSQL was not exercised.
