# Stage 7 — collaboration migration

## Pre-implementation contract audit (2026-10-27)

Inspected `client/graphs/shared.js`, `client/multiplayer/move-history.js`,
`client/puzzle/{multiplayer-bridge,progress,interactions,renderer}.js`,
`multiplayer.js`, `frontend/src/state/session.tsx`,
`frontend/src/services/{api,realtime}.ts`, `client/session/games.js`,
`backend/src/routes/api.ts`, `backend/domain/construction-history.js`, and
`game_engine.js`.

The original checkout at `/Users/alekhyaayinam/Desktop/All_Projects/UI_educational_game`
is on `refactor/modular-structure`. Its shared renderer differs only by the
Stage 6 native-submission resize exclusion; move-history is byte-identical.
The original remains the behavior reference, not a proposed new domain model.

- `submitConstructionTurn`: student, collaborative phase, current round-robin
  turn only. REST `POST construction/submit` accepts `{puzzleProgress, boardEdges,
  constructionRevision, requestId}`. Full progress is normalized and accepted;
  **only the first usable nonexisting board edge** is added. Removing a visual
  connection from progress does not delete existing `sharedEdges`. These are
  server semantics, not bugs this frontend stage may silently change.
- `submissionIdentity` checks actor/request receipt before phase/turn checks.
  Same actor+ID+canonical body returns current game without a second turn;
  changed body for same ID or stale supplied revision returns 409. Receipts cap
  at 128. Legacy keeps an ID for an identical game/user/body signature after an
  error, and clears it on success. Never auto-retry a mutation with a new ID.
- `executeNodeMove` (`POST moves`) and proposal execution preserve original
  candidate-edge semantics and turn rotation. These endpoints have no revision
  or request-ID protection. UI must prevent duplicate pending submissions.
- `POST construction/reset` ignores its body: teachers reset entire board;
  game members undo the latest snapshot (not necessarily their own turn).
  There is **no reset/undo request-ID or revision contract**. Client-side
  serialization cannot protect against another browser's concurrent reset or
  a lost-response retry. Do not invent guarantees or change backend in Stage 7.
- Server snapshots restore shared edges, progress, proposals, participation,
  and turn. Undo increments revision, annotates the matching history record;
  teacher reset clears recent history and receipts, increments revision, and
  reinitializes the existing round-robin algorithm.
- History: `recordTurn` increments monotonic sequence/revision, derives accepted
  diffs, retains last 10 records. Render descending sequence, newest badge,
  counts and first two summaries, details for >1 change, undone attribution.
  Only server records may be displayed as accepted history.
- Imported collaborative puzzles use the original fixed event grid, all rows
  reserved, event click ordering, four argument roles, private-board geometry
  (agent arrow direction reversed), placed/connected modes, distractors, and
  temporary local edits until explicit Submit move. Non-turn students and
  teachers read the board. Side panels, node details, highlights remain UI.
- Original generic graphs use event-key clusters, 150x74 nodes, 16px gaps,
  48/56 cell padding, 70/78 endpoint gaps and original cubic curves. Candidate
  edges from one's proposals are executable from selected-node details.
- Existing zoom helpers implement fit-to-max 0–100 interpolation, maximum 1.5;
  unused shared fallback constants 2.4 do not override the puzzle viewport.
  Fixed grid remote updates preserve viewer position; active gestures preserve
  live DOM. Geometry reads while hidden are a known original zero-arrow defect.
- React already owns one authenticated Socket.IO lifecycle. `game:join`, then
  `graph:recover` on connect/reconnect trigger actor-specific REST reconciliation;
  game/phase/graph invalidations are coalesced by 100ms. Existing legacy controller
  polls ETags every 3 seconds as fallback. Keep this architecture and one session.
- Current legacy DOM: `#mpGraph`, shared board/stage/columns, controls,
  `#mpNodeDetail`, `#mpRecentMoves`, highlight guide. Later discussion/corrections
  still use the same legacy graph panel: retain their renderer and references.

Implementation and verification results will be appended after testing.

## Native implementation and ownership

React renders the imported and generic collaborative graphs, controls, source
text, candidate-node details, highlight guide, and Recent Moves. The new screens
contain JSX, not HTML injection or calls into a legacy DOM renderer.

`CollaborativeConstructionPanel` uses the existing session projection and
`useConstruction`. The latter owns one provisional snapshot with a base revision;
it never appends accepted moves or owns a client undo stack. A same-revision
refresh preserves local edits. Newer revisions reconcile from the server, deferred
until an active card/connector/pan gesture finishes. A gesture based on an old
revision cannot commit over a newer board. Informational feedback explains the
adoption. Draft recovery is scoped to user/game/base revision and current turn.

`send` serializes mutations, uses the existing identity-fenced request bridge,
then `adoptGame` updates the existing gameplay/session projection. Both adoption
and legacy `loadGame` reject older construction revisions. A delayed mutation
response after a teacher reset cannot restore the old graph. Unmounted and expired
identities cannot adopt a late response. Errors trigger the existing REST recovery
path, never automatic mutation replay. Submit retries retain the same ID/body for
identical revision and content. Reset/moves remain their original empty-body and
candidate-edge contracts with the limitations documented above.

The React session still owns the sole Socket.IO connection. No socket, socket
listener, poller, auth controller, or graph-operation protocol was added here.
Existing game/phase/graph invalidation, actor-specific REST reads, 3-second ETag
fallback, room rejoin and graph recovery remain in use. Provisional edits are not
broadcast as accepted state.

`CollaborativeGraph` reuses native EventCluster/ArgumentTarget/ArgumentCard,
GraphCanvas/GraphViewport/ZoomControls, usePuzzlePointer/usePuzzleViewport and the
existing typed geometry. It retains the fixed event grid and its agent arrow
direction, click ordering, legal wrong-answer placements, replacement, connector
preview, green eligible targets, disconnect, keyboard placement and cancellation.
Node ownership and move names use the same student-only roster color order.
Shared edges retain original role/neutral rendering; the server does not attach
complete per-edge author metadata, so authors are not inferred from ownership.

`GenericCollaborativeGraph` uses typed original cluster/curve formulas and the
Stage 6 viewport. Native selected-node details preserve current edges and proposal
candidate execution via `POST moves`. Pointer down on a node does not start a
competing viewport pan. Unlike the old hidden-measurement renderer, its paths
exist correctly on first reveal.

`RecentMoves`/`MoveCard` use server sequence keys and native details elements,
retain open disclosures during refresh, preserve descending ordering, newest
badge, counts, summaries and undo attribution. An always-visible latest accepted
actor/turn/affected-event summary keeps the latest move identifiable even when
its graph event is far down a large board. No automatic scrolling/refitting is
used to draw attention to it.

Collaborative viewport metadata uses its own cache namespace and identity. Fit is
established once for the fixed grid; 0% is fitted, 100% is 1.5, Reset selects fit.
Ctrl/Cmd wheel and synthetic pinch use the existing focal-coordinate calculations.
Neither new server projections nor active gestures change its fit baseline.
Scroll, zoom and mounted graph identity survive tab navigation and recovery.
Private and comparison caches remain independent.

The compatibility loader adds a native collaboration slot beside a retained
`legacySharedConstruction` wrapper. During construction the wrapper is hidden and
legacy graph/progress/history render entry points return without building a graph.
For discussion/corrections/results the original wrapper and renderer remain.
Standalone legacy startup has no ownership flag and keeps the original paths.

## Files changed (23 implementation files + this report)

New files under `frontend/src/collaboration/`:

| File | Responsibility |
| --- | --- |
| `CollaborativeConstructionPanel.tsx` | Feature composition, source, status and latest-move summary |
| `CollaborativeGraph.tsx` | Native imported-puzzle grid, cards, connectors and independent viewport |
| `GenericCollaborativeGraph.tsx` | Native generic shared graph and node selection |
| `TurnControls.tsx` | Turn state, pending/disabled actions, undo/reset and submit |
| `RecentMoves.tsx` | RecentMoves and MoveCard, server history and stable disclosures |
| `NodeDetail.tsx` | Existing/current/candidate edges and authorized Execute controls |
| `HighlightGuide.tsx` | Original explanations rendered as native JSX |
| `useConstruction.ts` | Provisional edits, mutation serialization, revision recovery and retry identity |
| `geometry.ts` | Original generic cluster and curve math as typed pure functions |
| `model.ts` | Pure history descriptions, candidate filtering, event attribution and roster colors |
| `types.ts` | Existing collaboration view and payload contracts |

Integration files:

| File | Change |
| --- | --- |
| `frontend/src/components/NativeScreens.tsx` | Mount native collaboration after the initial phases; preserve game identity |
| `frontend/src/state/session.tsx` | Ownership flag, guarded game adoption command, lower-revision publication guard |
| `frontend/src/services/legacy-loader.ts` | Native slot and retained later-phase wrapper; runtime asset version |
| `frontend/src/puzzle/usePuzzleViewport.ts` | Optional cache namespace; private default preserved |
| `frontend/src/puzzle/GraphViewport.tsx` | Optional zoom-control ID prefix; existing IDs preserved by default |
| `frontend/src/puzzle/ArgumentCard.tsx` | Optional native attribution content |
| `frontend/src/puzzle/EventCluster.tsx` | Optional native node attribution content |
| `multiplayer.js` | Identity/route/revision-fenced adoption into the existing controller |
| `client/session/games.js` | Reject a GET response older than the adopted construction revision |
| `client/graphs/shared.js` | Construction ownership guards; later-phase and standalone renderer retained |
| `client/multiplayer/move-history.js` | Leave native history ownership to React |
| `client/puzzle/multiplayer-bridge.js` | Retire collaborative legacy rendering/refresh preservation only in native mode |

No backend, scoring, API schema, Prisma schema, persistence, dependency, checked-in
test, or existing stored-game changes were made in Stage 7.

## Verification

Environment: actual macOS ARM64, Node v22.23.4, Prisma Client generation v6.19.3.
Actual checkout: `/Users/alekhyaayinam/Projects/React_framework_of_edugame`.
All browser writes used isolated stores under `/private/tmp`, with
`PERSISTENCE_DRIVER=json IMPORT_LEGACY_STORE=false LOCAL_STORE_PATH=...`.

- Development: `npm run dev`, including shared build, Prisma generation and
  automatic legacy asset generation, serves React on 5173 and Express on 8000.
- Production: `npm start` runs its full `npm run build` prestart (legacy assets,
  shared, frontend TypeScript/Vite, Prisma generation and backend TypeScript),
  then serves React/Express on 8000 with JSON persistence.
- Existing `npm test`: **26 passed, 0 failed, 0 skipped** (engine 21, backend 4,
  frontend 1). Backend coverage includes three-player Socket.IO collaboration,
  server validation, stale revisions and recovery.
- Temporary Stage 7 controller/geometry/history/color tests: **20 passed, 0
  failed, 0 skipped**; staging frontend Vitest total is 21 including the existing
  frontend test. Cases include serialization, retry-ID stability, rejection,
  deferred reconciliation, unmount fencing, generic revision updates, late
  responses, original curve formulas and roster color order.
- Native browser scenarios: **174 checks passed in development (5173), 174 passed in production (8000), 0 failed and 0 skipped in each mode; no uncaught browser exceptions**.

Native scenario breakdown, per mode:

| Scenario | Checks |
| --- | ---: |
| New teacher + two-student collaboration, turns, placement, connection removal, history, undo/reset | 22 |
| New 18-event graph, focal zoom, gesture/refresh, reconnect, simultaneous writes, delayed reset response | 18 |
| New generic graph, first-reveal arrows, candidate execution, latest-revision submit and guide | 8 |
| Existing session/socket/recovery/expiry regression | 14 |
| Prior native authentication, screens, role styling, roster and phase controls | 18 |
| Prior puzzle interactions, cancellation, proposal parity and shared workflow | 25 |
| Prior private save/draft/image recovery | 9 |
| Prior private geometry/viewport stability | 22 |
| Prior submitted graphs and comparison lenses | 27 |
| Prior generic submissions and stale route/score response checks | 11 |
| Total | 174 |

The prior puzzle harness was adapted only in `/private/tmp` to use native shared
selectors and preserve its collaborative-phase transition. Earlier harness
iterations also needed lowercase registration names, measurement-frame waits, original drag-to-replace gestures, and
Socket.IO-only disconnects (closing Vite's HMR socket reloads the development
page). These harness errors were corrected; no repository test was edited.
Browser-discovered implementation issues fixed before completion included null
session projection handling, competing generic pan/node clicks, generic revision
tracking and teacher-inclusive color indexing. Proxy EPIPE/ECONNRESET logs during
intentional WebSocket disconnects were expected; recovery was explicitly checked.

### Comparable legacy baseline

Same selected 28 unchanged standalone legacy browser tests: **15 passed, 13
failed, 0 skipped**. Exact file/line/title/status identities match both saved
Stage 6 and saved Stage 5 baseline JSON results. These tests launch `server.js`
with isolated fixture stores; they do not exercise the native React app.

| Failure location | Count | Verified stopping condition |
| --- | ---: | --- |
| `test/browser/fit-relative-zoom.spec.js:42` | 1 | Fixture cannot find private event-1 cluster before lens assertions; deeper cause not established here |
| `test/browser/lenses-lifecycle.spec.js:109` | 1 | Annotated pre-existing hidden shared-graph zero-arrow defect in the retained discussion renderer |
| `test/browser/lenses-lifecycle.spec.js:5` and `puzzle-construction.spec.js:5` | 2 | Wait for the old “Initial proposal submitted” status precondition |
| `test/browser/submission-attribution.spec.js:89` (1/2/3 players), `:178`, `:206` (puzzle), `:254` (three cases), `:384` | 9 | Same old status precondition; those tests never reach their later geometry assertions |

The status assignment was already commented out before Stage 7. Do not count
those later assertions as verified by this suite. The separate native scenarios
exercise submissions/lenses/geometry successfully. No full browser-suite-green
claim is made.

Local diagnostics: `/private/tmp/stage7-legacy-regression.json`,
`/private/tmp/stage7-legacy-browser-results`, native scenario `.cjs` files and
`*-dev*.log` / `*-prod.log` files under `/private/tmp`; temporary unit file is in
`/private/tmp/mosaic-stage7/frontend/src/collaboration/stage7.local.test.tsx`.
These are not copied into the repository.

## Limitations and remaining legacy dependencies

1. Undo/reset and candidate `/moves` have no server idempotency/revision support.
   UI serialization and recovery prevent ordinary double-clicks, not all
   cross-client or lost-response ambiguity. Backend changes require separate approval.
2. Progress disconnection/replacement does not necessarily remove an existing
   domain `sharedEdge`; the original submit endpoint accepts progress and at most
   one new usable edge. This Stage preserves that existing behavior and reports
   it rather than silently changing rules or claiming deletion guarantees.
3. Browser tests use Chromium and synthetic wheel/pinch input. Physical macOS
   trackpad gestures, Safari/Firefox and a real classroom LAN were not verified.
4. The legacy discussion first-reveal arrow defect remains outside this stage.
   Native collaborative generic arrows pass first-reveal checks.
5. Existing legacy puzzle data-description helpers still supply ordered argument
   and distractor models. The collaborative graph renderer itself is native.
6. Session routing/publication and actor-specific polling still pass through the
   compatibility controller; React remains the only session/socket owner.
7. Discussion/chat, corrections, results/feedback and later-phase shared rendering
   remain legacy. Teacher solution “Study/Review” island remains separately legacy;
   submitted teacher review remains the Stage 6 native implementation.
8. History is the server's last 10 accepted turns. No missing historical records,
   per-edge authors, team rooms or new gameplay semantics are invented.

## Integrity and next stage

Real `data/game_store.json` retained SHA-256
`dcdfca2a1c74da659ffd84c1851fe83fc7808f7274c919d3c9eae95df5c9df77`.
No commit or push was made; HEAD remains
`6c37388cf680879e923e43f11371767d616eb7d4`.
Build-generated TypeScript/config metadata was restored byte-for-byte from the
Stage 7 starting snapshot, including the pre-existing user modification to
`frontend/tsconfig.app.tsbuildinfo`. No source differences outside the 23 listed
implementation files and this report were introduced. Temporary test servers
were stopped.

Recommended Stage 8: native discussion/chat and phase-specific feedback/correction
or results screens, with the retained shared graph's discussion focus/score
annotations migrated only under that stage's approved scope. Preserve server
scoring, approval, chat moderation and phase contracts; add direct parity checks
for discussion focus and the known first-reveal geometry defect. Removing remaining
legacy infrastructure is not part of Stage 7.

Stop after Stage 7; no Stage 8 work has been started.
