# Stage 4 — Native private puzzle board and interactions

## Completion and scope

The multiplayer private puzzle board is native React + TypeScript for students'
Initial Proposals and teachers' solution-board views. React owns events, cards,
targets, placements, connections, selection, pointer gestures, story/images,
and private drafts. Native content is JSX, not injected legacy HTML and not
constructed by the legacy puzzle renderer.

The existing graph calculations and advanced viewport behavior remain behind a
narrow adapter for Stage 5. Collaborative construction, comparison lenses,
proposal processing, scoring, and teacher review retain their existing legacy
implementations. Standalone preview remains on its existing legacy path.
`LegacyGameHost` and the original modules have not been removed. No Stage 5
migration was started.

There were no Stage 4 changes to backend rules, API contracts, Prisma schema,
persistence, scoring, dependencies, or stored game data. No commits or pushes
were made. Pre-existing working-tree changes were preserved.

## Reference inspection and DOM inventory

The functional reference is `refactor/modular-structure` at
`94dd468a697310409ad7f6375488701f85b80973`. Before Stage 4, the current progress,
controller, import and multiplayer-bridge modules matched that reference.
Current renderer/interaction differences were the previously added gesture
cancellation safeguards; those were retained.

[The pre-change DOM inventory](PUZZLE_DOM_INVENTORY_STAGE_4.md) records 825
DOM-related lines across the entry and six puzzle subsystems, with baseline
source line numbers. It includes element references, queries, layout reads,
attributes/styles, rendering mutations, pointer capture and listener bindings.
The following function families were inspected:

| Module | DOM readers/writers and responsibility | Stage 4 boundary |
|---|---|---|
| `app.js`, `client/core/dom.js` | Factory wiring, static element references and global puzzle interfaces | Original runtime remains separate; native APIs are explicit adapters |
| `client/puzzle/renderer.js` | `renderStory`, `renderStoryboard`, `renderPuzzle`, side columns, event/card/target builders, edge updates, score badges, review | Native private content uses JSX; global legacy graph/score updates exclude native subtrees |
| `client/puzzle/interactions.js` | Selection, event/card movement, placement/replacement, connectors, image movement, target hit testing, reset/cleanup, zoom and pan | React owns private gestures/placements; only the existing viewport/zoom machinery is reused |
| `client/puzzle/progress.js` | Graph/progress export, snapshot restoration, event inference, notifications and multiplayer save/restore | Native snapshots are built from state; legacy private flush delegates to the same native queue |
| `client/puzzle/controller.js` | Game initialization, timer/scoring/reset, panels/mode controls and target switching | Retained for legacy consumers; it does not build native private contents |
| `client/puzzle/imports.js` | ZIP parsing, event/scene normalization, image hydration and standalone import bindings | Existing format and backend import behavior are unchanged |
| `client/puzzle/multiplayer-bridge.js` | Proposal DOM reads, board selection, refresh protection, mounting/reconciliation and global puzzle APIs | Native private path skips legacy rendering and exposes typed snapshot/proposal APIs |

## Components, hooks and models

New files under `frontend/src/puzzle/`:

| File | Components or responsibility |
|---|---|
| `PuzzleBoard.tsx` | `PrivatePuzzleBoard`, `PuzzleBoard`, `PuzzleProgress`, stable portal composition and the explicit legacy review island |
| `EventCluster.tsx` | `EventCluster`, `ArgumentTarget` |
| `ArgumentCard.tsx` | `ArgumentCard`, `ArgumentValue` |
| `DragPreview.tsx` | Clipped, viewport-coordinate drag preview |
| `StoryPanel.tsx` | `StoryPanel`, `Storyboard`, `EventCard`, `SceneImage` |
| `usePuzzleDraft.ts` | Canonical private snapshot, revisions, serialized saving, stale-response guards and local recovery |
| `usePuzzlePointer.ts` | Pointer capture, selection, hit testing, cancellation and listener cleanup |
| `usePuzzleViewport.ts` | Typed bridge to existing viewport calculations; React-owned SVG geometry output and scroll recovery |
| `usePuzzleImages.ts` | Committed image URL allocation, deduplication and cleanup, including Strict Mode replay |
| `model.ts` | Normalization, placement transitions, draft identity and compatible proposal construction |
| `types.ts` | Events, scenes, arguments, snapshots, gestures/geometry and adapter contracts |

Persistent snapshots retain the existing shape:

```ts
{
  version: 2,
  placedEvents: [{ eventId, left, top }],
  slots: [{ slotId, pieceId, mode: "placed" | "connected" }],
  loosePieces: [{ pieceId, left, top }]
}
```

The model also restores older slot-only snapshots by inferring placed events.
A card placement uses one card once; connector references can connect the same
card to multiple targets. Disconnection and replacement retain their existing
meaning. The reference's distractor values and alphabetical ordering are reused
as pure data helpers, without invoking its renderer.

The import/reference currently normalizes four argument roles per event:
Agent, Patient, Where/Location, and When/Time. Missing values remain `Not
specified`. Arbitrary new role parsing is not added by this migration; it would
require extending the existing import contract. Tests vary supplied argument
fields and verify this existing normalization rather than inventing new rules.

## React/legacy integration

`frontend/src/services/legacy-loader.ts` creates a stable native portal beside
`#legacyPrivatePuzzle`, which contains the original private DOM. These are
separate subtrees. Native IDs use `reactPuzzle...`; the original IDs remain for
legacy consumers and standalone compatibility. Only the appropriate subtree is
visible. The parent compatibility panel may move between existing workspaces;
the portal target and native board remain mounted.

`client/puzzle/react-adapter.js` provides three explicit services:

- `describe`: reference argument/distractor/order helpers returning data only.
- `measure`: read-only geometry using the original anchors and cubic curves.
  The measurement part of `updateStoryArgumentGraphEdges` was extracted without
  changing its math. React applies the returned SVG attributes and label positions.
- `viewport`: the existing fitted zoom, wheel/pinch and pan controller, with a
  separate state object containing only viewport transients. It never owns
  native placements or puzzle progress. It exclusively controls the outer
  canvas/viewport dimensions and transform properties.

The adapter also renders the existing teacher Review UI into an explicitly
unmanaged review host. That legacy review renderer does not build or mutate the
native private board. Review's temporary observers/frames are cleaned up.

Legacy global graph/slot/score mutations exclude `[data-native-puzzle]`.
Native pointer handlers are not installed through the legacy interaction
controller. The viewport and wheel binders now return cleanup functions;
existing consumers retain their behavior when those return values are unused.

`window.mosaicPrivatePuzzle` is a typed temporary interface for snapshot,
receive, flush, proposal and zoom access. Existing global puzzle interfaces
route to it only for the matching current game/user/private phase. The check
reads the synchronously updated session projection, preventing a stale React
render from serving a private snapshot to collaborative gameplay during a
phase transition.

`SessionProvider` remains the only authentication and Socket.IO owner. Stage 4
adds no connection, restoration loop or independent game poller. Native submit
calls the existing `submitPuzzleProposal` through a typed command. That existing
workflow retains its known-node filtering, permission checks and API request.

## Draft, progress and interaction preservation

React draft state is separate from transient pointer/selection state. Movement
only updates the transient gesture; a valid drop commits one snapshot change.
The snapshot is cached per user/game in session storage, with a semantic model
identity that excludes story/image payloads. It does not duplicate imported
images into the browser's small storage quota or touch existing game-store data.

Saving keeps the original 450 ms debounce but uses a single serial queue.
Each outgoing snapshot has a local edit revision. Acknowledgements cannot
replace newer edits. Saved server timestamps and an acknowledgement fence reject
older refreshes; genuinely newer saved server progress is accepted only while
clean and not interacting. Remote progress is deferred during an active gesture.
Failed saves retain the draft, expose Retry, and recover across refresh. An old
unmounted board's response cannot erase a newer recovered draft.

Native submission and legacy flush consumers use that same queue, preventing a
second private autosave controller. The exported proposal includes the existing
changes, board edges, skipped entries, puzzle event/slot metadata and unplaced
pieces. A browser test compares it directly and deeply to the original DOM
builder for the same puzzle and snapshot, including ordering.

Pointer support includes capture, a movement threshold, keyboard selection,
click-to-place, scaled/scrolled hit testing, replacement, relation-to-card
connections, disconnect, Escape, pointer cancellation, lost capture and blur.
Releasing outside the native viewport cannot commit a card placement. The
preview is clipped to the interaction area so it cannot cover unrelated page
sections. Grid cells reserve their dimensions before placement.

Semantically incorrect arguments remain legal placements in valid targets, as
in the reference. Scoring evaluates those answers later. No role-based answer
validation was introduced. Existing labels remain on the cards; redundant outer
target headings are not reintroduced.

Image rendering uses incoming data URLs directly. Blob URLs created by the
native hook are allocated after commit and revoked on replacement/unmount,
including React Strict Mode effect replay. URLs owned by other code are not
revoked. Missing or failed images use existing-style placeholders. Story content
is escaped by React text rendering. Scene order, descriptions and optional
fields are retained.

## Files changed

New native files are listed above. Other Stage 4 source changes:

- `app.js`
- `multiplayer.js`
- `client/graphs/zoom.js` (listener/frame cleanup only; zoom math unchanged)
- `client/puzzle/renderer.js`
- `client/puzzle/interactions.js`
- `client/puzzle/progress.js`
- `client/puzzle/multiplayer-bridge.js`
- `client/puzzle/react-adapter.js` (new)
- `frontend/src/components/NativeScreens.tsx`
- `frontend/src/services/api.ts`
- `frontend/src/services/legacy-loader.ts`
- `frontend/src/state/session.tsx`
- `frontend/src/types/contracts.ts`
- `frontend/src/styles/migration.css` (existing student button theme under its native ID)
- `scripts/frontend-files.cjs`

Documentation:

- `docs/FRONTEND_STAGE_4.md`
- `docs/PUZZLE_DOM_INVENTORY_STAGE_4.md`
- `docs/FRONTEND_STAGE_3.md` (historical ownership notice)

No Stage 4 edits were made to `client/graphs/geometry.js`, original CSS sources,
backend source, database/schema, scoring modules, game engine, or package files.
Generated TypeScript metadata is restored to its exact pre-task contents after
verification, preserving the user's existing changes.

## Verification

Verified on macOS ARM64 with Node v22.23.4 and Prisma 6.19.3.

| Check | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Existing `npm test` (21 engine + 4 backend/Socket.IO + 1 frontend) | 26 | 0 | 0 |
| New temporary native model/draft/image tests | 17 | 0 | 0 |
| Development targeted Chromium scenarios | 66 | 0 | 0 |
| Production targeted Chromium scenarios | 66 | 0 | 0 |
| 12 selected existing legacy browser tests, Stage 4 | 10 | 2 | 0 |
| Same 12 tests, preserved Stage 3 baseline | 10 | 2 | 0 |

The temporary frontend run reports 18 total because it includes the existing
frontend test plus the 17 new tests. All temporary tests, adapted selectors,
scripts, stores, traces and screenshots remain under `/private/tmp`, outside
the checkout. Existing application tests were not edited to make them pass.

Each startup mode runs 14 session/socket/draft scenarios, 18 native screen
regressions, 25 board/compatibility scenarios and 9 image/recovery scenarios.
Coverage includes both roles, login/navigation, import, green highlights,
correct/incorrect placements, cancellation variants, keyboard placement,
connectors, scrolling at maximum zoom, fixed dimensions, fitted/max/Reset zoom,
wheel pan, images, privacy, saving/restoration, slow responses, failed saves,
refresh recovery, retry, proposal parity/submission, teacher Review, an actual
legacy collaborative move with multiplayer graph synchronization, lenses, and
All Submissions. One-, two-, three- and five-event imports are exercised, with
missing optional arguments, missing images and invalid image bytes.

No uncaught browser exceptions occurred in the final targeted runs. Expected
validation/authentication/offline errors are deliberately exercised. Native
board SVG paths and active-tab screenshots were inspected in addition to
compilation and state assertions. Earlier Stage 2/3 scenarios were adapted only
in temporary fixtures to use the intentional native selectors and wait for a
new game ID when identical titles are used.

`npm run dev` serves the React frontend on http://localhost:5173 with Express
and Socket.IO on port 8000. `PERSISTENCE_DRIVER=json npm start` completes the full
prestart build and serves the built frontend/API/socket transport on
http://localhost:8000. Full build and Prisma Client generation succeed without
PostgreSQL or Docker.

All verification servers use disposable JSON stores with
`IMPORT_LEGACY_STORE=false` and an explicit `LOCAL_STORE_PATH`. The real
`data/game_store.json` SHA-256 remains:
`dcdfca2a1c74da659ffd84c1851fe83fc7808f7274c919d3c9eae95df5c9df77`.

### Existing failures and comparison limits

1. `test/browser/fit-relative-zoom.spec.js`, **Graph and Event lens controls use
   their own fit baseline**: fails in `fixtures.placeAgent` waiting for the
   first event cluster, before lens assertions. It fails identically in the
   preserved Stage 3 copy. The fixture waits for teacher phase readiness without
   explicitly waiting for the student's updated interaction mode; a readiness
   race is the likely cause, not a verified new lens defect.
2. `test/browser/puzzle-construction.spec.js`, **teacher import and solution;
   private progress, connection, submission and resubmission**: expects
   `#mpStatus` to contain `Initial proposal submitted`, but the corresponding
   `setStatus` line is commented out in the existing proposal implementation.
   The trace records a successful `POST /api/games/g2/proposals` response (201).
   This same assertion fails on the Stage 3 baseline. The native submission
   workflow is separately verified by its API result and teacher review.

These existing fixtures use `server.js` and the standalone legacy client;
they are not the React/Express targeted browser environment. The two controlled
baseline runs are comparable to each other. They should not be combined with
historical full-suite counts to claim all historical failures are fixed.
The full historical suite was not rerun. Safari, physical touchpad/touch input,
and every large-import/device combination were not exhaustively tested.

There are no unresolved failures in the native targeted checks. Interim work
fixed an unplaced-piece metadata ordering mismatch against the reference.
A temporary test fixture was also corrected to await the newly opened game ID
rather than reusing a previous game with the same title; no application test
was changed for that fixture correction. An interim offline-save error assertion
also did not observe its intended injected failure. The temporary fixture now
awaits the native save queue before switching interceptors and asserts that the
failure request was actually aborted; the final recovery checks pass with these
barriers. No application behavior was changed to satisfy that assertion.

## Remaining dependencies and Stage 5 recommendation

Keep the original renderer/controller for standalone preview, collaborative
construction and legacy review; the proposal/lens/scoring modules; private
portal/global adapters; and generated legacy asset loading. Native private
rendering is complete within Stage 4 scope, but pure model helpers, read-only
curve measurement and advanced zoom/pan still use the existing implementation.
Those are explicit dependencies, not a claim that graph migration is finished.

Recommended Stage 5: move graph measurement, SVG curve/label output and advanced
viewport behavior into typed native modules/hooks while preserving the current
0%-fit/100%-maximum scale, Reset, cursor-anchored pinch, pan, connection anchors,
agent-arrow direction, SVG geometry, stable viewports and gesture-time layout
freeze. Use the current adapter and parity tests as the reference. Keep lenses,
collaborative construction, backend rules and scoring in their separately
approved stages. Stage 5 requires approval before work begins.
