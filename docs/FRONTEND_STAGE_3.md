# Stage 3 — Native React screens and workspace migration

> Historical Stage 3 report. Stage 4 now owns private puzzle rendering, drafts,
> and interactions in React; see [Stage 4](FRONTEND_STAGE_4.md) for the current boundary.

## Scope and ownership

Stage 3 is complete. Authentication, Home/My Games, creation/import/join,
rosters, and workspace chrome are native React + TypeScript. The board, graph
renderers, lenses, collaborative construction, chat, proposals, scoring,
corrections, and results remain in the existing gameplay runtime. Stage 4 has
not begun. No backend rules, API contracts, schema, storage implementation,
CSS sources, dependencies, or stored classroom data were changed in Stage 3.

React portals render JSX into empty layout slots prepared before runtime boot.
They do not inject legacy HTML or attach legacy handlers to the migrated UI.
The loader detaches the replaced chrome; the element collector retains those
detached references only to keep the standalone legacy controller compatible.
Legacy authentication/form/navigation/phase bindings are disabled in React mode,
and legacy roster/list/chrome rendering cannot reach React-owned elements.
The legacy shell remains the layout/visibility boundary around unmigrated panels.

## Native components and hooks

- `frontend/src/components/AuthenticationScreen.tsx`: login and registration
  dialogs, form validation and pending/error states; sample-account information.
- `frontend/src/components/MainNavigation.tsx`: Home/My Games, refresh, identity,
  and logout.
- `frontend/src/components/GameManagement.tsx`: `HomeScreen`, create + binary ZIP
  upload, join, `MyGamesScreen`, active/completed `GameCard` listings and empty,
  loading, error, and retry states.
- `frontend/src/components/WorkspaceChrome.tsx`: `PlayerRoster`, `GameTitle`,
  `PhaseProgress`, `JoinCode`, and `TeacherControls`, including remove player,
  phase help/progress, previous/next phase, end game, and copy code.
- `frontend/src/components/NativeScreens.tsx`: stable portal composition, native
  workspace tabs, source texts, player counts, role-theme and route presentation.
- `frontend/src/components/ScreenFeedback.tsx`: shared feedback/sample login UI.
- `frontend/src/components/workspace-model.ts`: typed presentation labels, role
  guidance, phase order and the existing student color palette.
- `frontend/src/hooks/useAction.ts`: synchronous duplicate-write lock, pending
  and error handling, and no state updates after unmount.
- `frontend/src/state/session.tsx`: `SessionProvider`, `useSession`, `useAuth`,
  React-owned identity/restoration, coalesced list requests, navigation, and the
  single existing Socket.IO lifecycle.

## Authentication transition

React reads/writes the per-tab `mpToken`, performs one `/api/me` restoration,
logs in/registers/logs out through the typed services, and expires the session
on a protected 401. It passes `{token,user}` to the gameplay adapter; the legacy
runtime does not independently restore identity or bind authentication forms.
The existing local-account-to-server migration fallback and registration/login
conflict fallback remain supported. Password validation follows the existing
Express contract (8–200 characters for registration).

Legacy publications are accepted only for the current token/user and update
only the game projection. They cannot replace React identity. Reads are aborted
on identity change. An already-sent legacy write may finish on the server, but
its response is rejected if the React identity generation changed; it cannot
repopulate a new or logged-out gameplay session. Writes are never automatically
retried. Logout clears local identity even if its server request fails.

The Stage 2 `createRealtimeSession` remains the only Socket.IO connection owner.
Listener cleanup, disconnect, reconnect, room rejoin and `graph:recover` are
retained. Notifications use the existing authorized REST projection and
legacy draft-preservation path rather than applying a room-wide graph object.
ETag polling remains the existing fallback; this stage does not replace it.

## Gameplay boundary and navigation

`LegacyGameHost` remains mounted across React routes. Native tabs call a narrow
adapter that selects the existing gameplay panel without recreating its DOM.
Available tabs/defaults still come from the existing phase/role presentation
logic; server authorization remains authoritative.

Home and My Games hide the current island without closing its game, stopping
its save lifecycle, or discarding its current draft. Reopening that game keeps
the board element and zoom. `client/workspace/react-boundary.js` captures only
legacy gameplay scrollers and restores them after the reveal/layout frames.
Its generation/key checks prevent applying a stale viewport after a game,
phase, tab, or identity change. It does not alter board contents or geometry.
Opening another game still uses the existing gameplay loading/persistence path.

The roster uses the same student-order palette as the existing graph renderer.
A removed player leaves the visible workspace after an authorized GET returns
403/404. A delayed denial cannot redirect a user who has already left for Home.

ZIP creation remains two backend requests. A failed ZIP import can leave a
created game shell, as permitted by the existing API. The UI reports this and
reuses that shell for a retry instead of creating duplicates. No existing game
or uploaded data is deleted as cleanup.

## Files changed in Stage 3

In addition to the native component/hook files above:

- `frontend/src/App.tsx`
- `frontend/src/services/api.ts`
- `frontend/src/services/legacy-loader.ts`
- `frontend/src/types/contracts.ts`
- `client/core/dom.js`
- `client/session/authentication.js`
- `client/session/games.js`
- `client/session/players.js`
- `client/workspace/navigation.js`
- `client/workspace/react-boundary.js`
- `multiplayer.js`
- `scripts/frontend-files.cjs`
- `docs/FRONTEND_STAGE_2.md` (historical ownership notice)
- `docs/FRONTEND_STAGE_3.md`

Existing changes to package files, Stage 2 realtime/host files and other
pre-existing working-tree edits were preserved and are not Stage 3 changes.
No commits or pushes were made.

## Verification

Verified on this macOS ARM64 host with Node v22.23.4 and Prisma 6.19.3.

| Check | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Existing `npm test`: engine 21 + Express/Socket.IO 4 + frontend 1 | 26 | 0 | 0 |
| Temporary transport, bootstrap and React-session tests (additional to the existing frontend test) | 18 | 0 | 0 |
| Existing selected legacy navigation browser tests | 3 | 0 | 0 |
| Development targeted Chromium scenarios | 32 | 0 | 0 |
| Production targeted Chromium scenarios | 32 | 0 | 0 |

The backend tests include authenticated three-player collaboration, revision
rejection and recovery. The temporary frontend tests cover bearer/ETag handling,
ZIP bodies, cancellation, expiry, socket lifecycle, bootstrap readiness, single
restoration/list requests, React identity ownership, cleanup, and late writes.
Temporary tests/scripts/results remain under `/private/tmp`, outside the checkout.

The 32 scenarios in each startup mode comprise 18 native-screen scenarios and
14 gameplay/session/socket scenarios. They verify both roles' registration,
login errors/retry, logout, themes, restoration/deep links (one `/api/me`),
Home/My Games/Back, empty/completed lists, invalid join, invalid ZIP/retry,
creation/import/join, roster updates/colors/removal/permissions, previous/next
phase through final results, end/reopen, workspace tabs, one socket per tab,
reconnect/rejoin/recovery, private drafts, actual argument dragging, active drag
survival during notifications, and mounted-board/zoom/scroll preservation.
No uncaught browser exceptions occurred in the final targeted runs. Teacher and
student screenshots were also inspected for the existing green/blue styling.

`npm run dev` served React at http://localhost:5173 with the Express API and
Socket.IO proxy. `PERSISTENCE_DRIVER=json npm start` completed its full prestart
build and served the built React application, Express API and Socket.IO at
http://localhost:8000. Prisma Client generation succeeded without PostgreSQL or
Docker. The full standalone `npm run build` also succeeded.

Every test server used a disposable store via `LOCAL_STORE_PATH` with
`IMPORT_LEGACY_STORE=false`. The real `data/game_store.json` SHA-256 remained:
`dcdfca2a1c74da659ffd84c1851fe83fc7808f7274c919d3c9eae95df5c9df77`.

Interim browser tests found and fixed scroll loss on Home/reopen and a delayed
removal-denial redirect race. The final relevant scenarios pass. Early sandbox
build attempts were blocked by Prisma dependency-directory write permissions;
the permitted full builds and startup subsequently succeeded on macOS.

### Limits

Only the listed existing browser tests were selected; the full historical
browser suite was not rerun. Its standalone legacy-server fixtures differ from
the Express/React targeted scenarios, so these counts do not establish that all
historical browser failures are resolved. Chromium was automated; Safari,
physical touchpad/touch input, and every lens/scoring interaction were not
exhaustively retested. Board/graph/lens/scoring source modules were not migrated
or rewritten. There are no unresolved failures in the checks listed above.

## Remaining dependencies and next stage

Keep `LegacyGameHost`, the generated `/legacy` assets, the native module loader,
temporary bridge/portal slots, detached compatibility references, game refresh
and polling controller, panel/viewport adapter, and existing gameplay modules.
Stage 10 may remove them only after all native replacements and parity checks
are complete, then remove asset synchronization and obsolete manifest entries.

Recommended Stage 4: migrate the private puzzle-board interface and interaction
state to typed React components/hooks, starting with board/card/drop-target
models and preserving existing valid-drop highlighting, role labels, images,
progress, pointer/touchpad behavior, stable layout and draft handling. Keep the
current renderer as the comparison baseline. Do not combine that work with the
later graph/zoom, lens or collaborative-construction migrations. Stage 4 requires
separate approval.
