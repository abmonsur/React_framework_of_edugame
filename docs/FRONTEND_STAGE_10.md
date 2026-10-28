# Stage 10 — Complete React Ownership and Legacy Runtime Removal

Completed and verified on macOS ARM64, Node v22.23.4, macOS 26.5.2 (October 27–28, 2026). The active React application no longer initializes the legacy frontend. The separate standalone implementation/checker is retained pending an explicit support decision. Stage 11 has not started.

## Audit before implementation

The actual repository is `/Users/alekhyaayinam/Projects/React_framework_of_edugame`. The configured Desktop path is absent. No legacy deletion is authorized by reachability assumptions alone.

| Ownership / dependency | Source and consumers | Classification / replacement requirement |
| --- | --- | --- |
| Native feature DOM | `frontend/src/components/NativeScreens.tsx`, puzzle/submissions/collaboration/discussion/results components | React already owns rendering; portal targets still require the injected shell |
| Bootstrap | App → LegacyGamePage → LegacyGameHost → services/legacy-loader.ts → `/legacy/index.html` + multiplayer.js → app.js | Essential runtime initialization; retire only when JSX shell and direct native data services pass parity tests |
| Auth | state/session.tsx SessionStore owns credentials, restoration, expiry and Socket.IO identity; legacy `identity` command mirrors it into client/core/state.js | Remove projection/controller identity; preserve local-account fallback and request generation guards |
| Current game | client/session/games.js `loadGame` publishes through bridge.publish | Essential controller. AbortController, ETag, read epochs, route/identity generation and construction revision guards must move together into React state |
| Poll/invalidation/recovery | games.js 3-second poll + mosaic:game-changed listener; React realtime.ts joins/leaves/rejoins and graph:recover invalidates REST | Single native socket already exists; preserve REST actor projection and coalescing, remove global event bridge only after native refresh owns it |
| Phase/tabs/body classes | client/workspace/navigation.js getAvailableWorkspaceTabs/renderWorkspaceTabs/renderWorkspacePanels and multiplayer.js renderGame | Essential presentation coordination including teacher solution visibility; replace with native phase/tab selectors and JSX conditional wrappers |
| Puzzle model | puzzle/model.ts describePuzzle → window.mosaicPuzzleReference.describe → client/puzzle/react-adapter.js → renderer.js pure eventArguments/distractor/sort functions | Essential pure transformations embedded in renderer factory. Port formulas/IDs/order unchanged into typed utilities |
| Private proposals | PuzzleBoard → submitPuzzle command → client/multiplayer/proposals.js submitPuzzleProposal; multiplayer progress bridge and window.mosaicPrivatePuzzle | Essential save-before-submit sequencing, proposal metadata and draft bridge. Replace with scoped React registration/commands; do not manufacture a different payload |
| Submission/lens data | submissions/types.ts reference() → window.mosaicSubmissionReference → comparison/react-adapter.js | Essential. Adapter calls pure subsets of comparison/model.js, submissions.js, graph-event.js, source.js; graphs/submission.js; puzzle/progress.js. These factories also contain DOM builders and cannot be removed or replaced by a simplistic edges-only mapper |
| Proposal score/select | same reference adapter → proposals.js scoreProposal/selectProposal | Essential REST commands plus stale-read fences; selectedProposalId/state effects must be audited separately from server results |
| Native drafts | usePuzzleDraft/useConstruction/useChatDraft | Native owners; retain identity namespaces, pending/retry semantics, gesture deferral and construction revisions |
| Geometry / viewports | puzzle/geometry.ts, viewport.ts, usePuzzleViewport; submissions/geometry.ts, useGraphViewport/useSubmissionGeometry; results/useResultsGeometry | Already native. Old reference.measure/viewport/review are no longer active renderer dependencies, but retained diagnostic/standalone consumers must be distinguished |
| ZIP / image processing | frontend GameManagement sends raw ZIP to unchanged backend import endpoint; server_sim_zip.js handles format; native usePuzzleImages hydrates/revokes object URLs | Backend import remains essential and out of scope for deletion. Native metadata and image mappings must remain unchanged |
| Feedback | native Results/status/toast; bridge.feedback called by legacy controller commands | Native UI, obsolete cross-runtime publication only after commands move |
| Legacy listeners | multiplayer.js bindEvents, app.js import/viewport bindings, workspace/react-boundary.js, legacy resize/drag/zoom and DOM lookup factories | Some handlers target detached or hidden compatibility elements, others still coordinate active commands; do not remove them before consumers move |
| Standalone checking | client/puzzle/controller.js checkPuzzle → client/puzzle/scoring.js createPuzzleScoring; app.js/controller import it | No exposed React route. Retained standalone entry/server.js and legacy asset URLs still exist. Preserve checker as independently importable module; no backend endpoint imports the browser scorer. Semantic + lexical behavior is separate from multiplayer backend/domain/scoring.js |
| Static assets / styles | frontend/index.html links `/legacy/styles.css`; sync-legacy.mjs generates/copies dist wholesale; CSS imports styles/* and references images | Styles/assets are required despite rendering migration. Replace distribution dependency without deleting selectors or changing design; legacy build/server entry remains a separate compatibility consumer |
| Backend | backend/src/services/legacy-engine.ts and backend/domain/* / game_engine.js / server_sim_zip.js | Explicitly outside frontend deletion scope; do not remove because of legacy names |

The original comparison baseline is `/Users/alekhyaayinam/Desktop/All_Projects/UI_educational_game`, branch `refactor/modular-structure`. Stage 9 proved authoritative graph scoring and buildFinalResults match that original. Stage 10 must preserve old data transformations as well as native viewports; existing React component presence alone is not evidence that runtime removal is safe.

The following record distinguishes completed replacements from retained separate-mode dependencies. Native-unreachable DOM builders, templates, global compatibility adapters and listeners remain in the standalone source tree only because that separate entry point still imports them. The loader/page/sync entry files have no remaining native consumers and are removed; no legacy renderer is invoked to create native content.

## React ownership after replacement

`main.tsx` mounts `BrowserRouter → SessionProvider → App → NativeScreens`. There is no legacy initializer, downloaded HTML, portal target discovery, hidden legacy workspace, global state adapter, or second application bootstrap on this path. `NativeScreens` composes the existing native feature trees directly. Stable identity keys retain feature instances across tab/Home/My Games changes; a different user/token/game/import creates a new identity. Construction and Results siblings have distinct keys.

| State | Authoritative owner / synchronization |
| --- | --- |
| Identity, token, restoration, expiry, logout | `state/session.tsx` SessionStore; existing ApiClient; one `/me` restoration; session generation guards; local-account migration fallback preserved |
| Actor-specific server game, phase | SessionStore `loadGame`; phase is read from GameView, never independently advanced client-side |
| Game reads | AbortController, read sequence, identity generation, per-game write epochs, route guard, ETag and construction revision checks; older write acknowledgements are never installed as current GameView |
| Navigation / tabs | React Router; `state/workspace.ts` reproduces original role/phase tabs (including Reading in every phase) and phase defaults; native JSX visibility |
| Multiplayer | Existing `services/realtime.ts` connection, scoped to authenticated identity; selected room leave/join, reconnect/recover and coalesced invalidation; actor REST reconciliation; one nonstacking 3-second ETag poll |
| Private draft | Existing `usePuzzleDraft`; native snapshot, identity cache, debounce/save/retry, dirty and gesture guards. A scoped `registerPuzzle` handle exposes only proposal/flush to SessionStore; no window adapter |
| Collaborative draft/revisions | Existing `useConstruction`; unchanged REST payloads/revision handling, pending gates, local board and deferred remote replacement during gestures |
| Chat draft / corrections | Existing native `useChatDraft`, discussion/correction hooks and `usePhaseMutation`; scoped session methods replace global bridge access; mutation acknowledgements trigger recovery instead of replacing newer state |
| Viewports / gestures | Existing per-feature hooks and sessionStorage namespaces; no global zoom manager. Private, shared, submitted, comparison and Results remain independent |
| Page scroll | `hooks/usePageScroll.ts`; identity/view-local cache and scoped listener cleanup, separate from graph viewport state |
| Results / feedback | Existing native Results/Review components consume server scores; scoped session status/toast, 12-second toast timer and identity cleanup. No score calculation moved into React |

`submitPuzzle` captures the existing native proposal, flushes the native draft before POST, preserves batch changes/boardEdges/puzzle/puzzleProgress/skipped/offGraphPlacements/count metadata and filters only unknown graph endpoints exactly as before. Teacher score requests coalesce by identity/game/proposal and refresh the actor view. Selecting an unscored teacher proposal retains its original autoscore behavior. Generic add/remove/update proposals now have native JSX forms with the original field order and wire contract; backend validation remains authoritative.

### Data adapters

- `puzzle/arguments.ts`: original event argument normalization, deterministic distractor priority/IDs/rate, text comparison and alphabetic sorting. The existing `puzzle/model.ts` remains the sole proposal/snapshot transformation owner.
- `submissions/reference.ts`: 72 required pure comparison/submission/evidence/layout helpers extracted from the audited legacy factories, behind the existing typed `SubmissionReference` interface. No renderer, globals, listeners or initialization. React context supplies a per-game service through `submissions/context.ts`; all consumers use `useSubmissionReference`.
- The 72 original JavaScript helper bodies were compared against `refactor/modular-structure` commit `94dd468a697310409ad7f6375488701f85b80973`: **72 identical, 0 different**. Original browser scoring and backend scoring files also remain byte-identical to that refactor source. Frozen independent oracles exercise ported behavior, historical snapshot versions and both roles/phases.
- The compatibility helper internals deliberately retain broad explicit `any`/record types for heterogeneous historical imported JSON. Public contracts are typed and strict frontend compilation has `allowJs:false`; this is not a claim of exhaustive runtime validation or fully tightened internal metadata types. Tightening these boundaries with additional historical fixtures is a remaining maintainability task.

## Files and removal decisions

Paths here are relative to this repository. These are Stage 10 changes, not the pre-existing uncommitted Stage 1–9 work.

**Added:**

- `frontend/scripts/sync-assets.mjs`
- `frontend/src/components/GenericProposalForm.tsx`
- `frontend/src/hooks/usePageScroll.ts`
- `frontend/src/puzzle/arguments.ts`
- `frontend/src/state/workspace.ts`
- `frontend/src/submissions/context.ts`
- `frontend/src/submissions/reference.ts`
- `frontend/src/services/legacy-markup.ts` (unit-only parser, not imported by the application)
- `docs/FRONTEND_STAGE_10.md`

**Modified:**

- `.gitignore`: ignore only the two replacement generated asset directories; the existing `test/` ignore already covers local regressions.
- Root `package.json`: native build no longer runs standalone template/runtime generation; `build:legacy` remains explicit and `test:browser` prepares its separate fixtures.
- `frontend/package.json`, `frontend/index.html`: native asset sync and `/mosaic/styles.css`.
- `frontend/src/App.tsx`, `components/NativeScreens.tsx`: direct native composition, no LegacyGamePage or portal shell; preserved shared CSS, logo and screen structure.
- `frontend/src/components/LegacyGameHost.tsx`: removed the runtime component; retained only a re-export required by the unchanged existing parser unit test. There is no `LegacyGameHost` React component and no production import of this file.
- `frontend/src/state/session.tsx`, `services/realtime.ts`: native command/read ownership, removed global invalidation constant/bridge.
- `frontend/src/puzzle/PuzzleBoard.tsx`, `puzzle/model.ts`, `puzzle/types.ts`: scoped native proposal/flush registration and pure argument service, no global puzzle adapter.
- `frontend/src/collaboration/useConstruction.ts`, `discussion/usePhaseMutation.ts`, `results/FeedbackNotifications.tsx`: scoped session requests/feedback instead of window bridge calls.
- `frontend/src/submissions/{AllSubmissionsView,ComparisonWorkspace,GraphLens,SourceLens,SubmissionGallery,SubmissionGraph}.tsx`, `submissions/types.ts`: context service and explicit pure-helper dependencies; removed global reference declaration/getter.
- `frontend/src/submissions/useGraphViewport.ts`: preserve an early requested zoom percentage until initial fit measurement, instead of silently dropping it.

**Deleted obsolete native entry files:**

- `frontend/src/pages/LegacyGamePage.tsx`
- `frontend/src/services/legacy-loader.ts`
- `frontend/scripts/sync-legacy.mjs`

The old `frontend/public/legacy/` is disposable generated output formerly rebuilt wholesale by sync-legacy; native asset preparation removes it. No root legacy source, template, stored game or standalone implementation is deleted. Clean-checkout predev/prebuild creates `/mosaic/` styles/logo and `/standalone/puzzle-scoring.js` directly from the retained sources, with no need for an existing root `dist/` or public legacy bundle. Production output contains `assets`, `mosaic`, `standalone`, and `index.html`. The bundled app contains none of the former global adapter/host/legacy-loader symbols or multiplayer.js imports.

### Retained code and standalone checking decision

| Retained | Reason / reachable consumer |
| --- | --- |
| Root `app.js`, `multiplayer.js`, `client/**`, `templates/**`, `legacy/**`, root `server.js`, `scripts/build.cjs` / `frontend-files.cjs` | Separate existing standalone build/server and old browser regression fixtures remain consumers. They are absent from native startup/network/module imports. Broad deletion would remove that separate mode and needs explicit approval |
| `client/puzzle/scoring.js` | Standalone semantic/lexical checker, imported by standalone controller; no backend endpoint uses this browser scorer. Native asset sync exposes the unchanged factory at `/standalone/puzzle-scoring.js`, without importing app.js or installing runtime listeners |
| `styles.css`, `styles/**`, `Mosaiclogo1.png` | Shared visual assets still required by the native UI and standalone build; source bytes unchanged |
| `components/LegacyGameHost.tsx` test alias and `services/legacy-markup.ts` | Existing unchanged parser test only. Neither is in the native import graph or built bundle; remove with that obsolete parser test when test retirement is explicitly approved |
| Backend legacy-named engine/domain and ZIP handling | Active backend logic, explicitly outside frontend removal scope |

**Standalone status:** no checker button/route is exposed in the native React workflow, as in Stage 9. The standalone application remains available through its explicit build plus `server.js`; the semantic/lexical scorer can also be imported independently. To run the retained separate mode without the real store: `npm run build:legacy`, then `PORT=8001 GAME_STORE_PATH=/private/tmp/mosaic-standalone-stage10.json node server.js`. This does not start React. Exact scoring and blocked-semantic-import lexical fallback were verified. Successful external model download/inference was not verified. Options are to retain the separate mode, approve a native checker screen in a future stage, or explicitly approve its retirement. That product-dependent deletion portion is stopped; the checker and standalone sources remain intact. No product decision was assumed.

## Regression verification

Tests run on the actual macOS ARM64 checkout with Node v22.23.4, Chromium and JSON persistence. Automated servers use `IMPORT_LEGACY_STORE=false` and a new `LOCAL_STORE_PATH` under the system temporary directory; standalone fixtures instead use their existing fresh `GAME_STORE_PATH` and port 0. Existing game data is never used for testing.

The organized local suite lives in **ignored** `test/migration-stage10/`. It has `run.cjs`, shared native API/UI fixtures, 16 browser scenario scripts, 48 unit cases and frozen original parity oracles. Production imports none of it. Diagnostic globals are installed by some test fixtures only to read native DOM/cache and wait for saves; the dedicated ownership scenario uses the base fixture without these adapters, blocks every `/legacy/**` request, and asserts all former application globals are absent. Original geometry runs on immutable measurements/inert clones, never on React-owned DOM.

Coverage spans all 20 requested lifecycle areas: native login/register, games/create/import/join, private placement/connect/save/recovery/submit, teacher and student submitted graphs, all lenses/All Submissions, collaboration/turns/undo/reset/history, discussion/chat/corrections/approvals, Results/Review/completion/reopen, multiple student sessions, phase transitions, stale reads/writes, refresh/deep links/history/offline reconnect and logout. Socket and listener counts, active gesture stability, per-view zoom and node identity are asserted separately from compilation.

| Check | Passed | Failed | Skipped | Result / scope |
| --- | ---: | ---: | ---: | --- |
| `npm run build` | — | 0 | — | Shared/frontend/backend compilation and Prisma Client generation succeeded on macOS |
| Existing `npm test` | 26 | 0 | 0 | 21 engine tests + 4 backend tests (including three-player Socket.IO authoritative update/stale revision/recovery) + unchanged parser unit |
| Local typed adapter/navigation and scoped feedback units | 48 | 0 | 0 | 41 transformation/navigation cases + 7 native feedback cases |
| Final `npm run dev` browser run, 5173 | 278 checks / 16 scripts | 0 | 0 | Actual checkout, complete lifecycle; fresh JSON store |
| Final `PERSISTENCE_DRIVER=json npm start` browser run, 8000 | 278 checks / 16 scripts | 0 | 0 | Actual built bundle and Express API; prestart also rebuilt successfully |
| Selected unchanged standalone browser baseline | 1 | 2 | 0 | Same pre-existing failures as Stage 8/9; separate application |

The native numbers are explicit scenario assertions/check groups, not 278 separately registered Playwright test cases. Each scenario script exits unsuccessfully on a failed assertion. Final per-scenario counts:

| Scenario | Development passed | Production passed | Failed / skipped in either final run |
| --- | ---: | ---: | --- |
| discussion | 24 | 24 | 0 / 0 |
| races | 15 | 15 | 0 / 0 |
| collaboration | 22 | 22 | 0 / 0 |
| collaboration-errors | 18 | 18 | 0 / 0 |
| generic-graph | 9 | 9 | 0 / 0 |
| private-board | 25 | 25 | 0 / 0 |
| comparison-edges | 11 | 11 | 0 / 0 |
| private-geometry | 22 | 22 | 0 / 0 |
| lenses | 27 | 27 | 0 / 0 |
| draft-recovery | 9 | 9 | 0 / 0 |
| screens | 18 | 18 | 0 / 0 |
| session | 14 | 14 | 0 / 0 |
| results-geometry | 19 | 19 | 0 / 0 |
| results-recovery | 3 | 3 | 0 / 0 |
| results | 23 | 23 | 0 / 0 |
| native-ownership | 19 | 19 | 0 / 0 |

Final artifacts and logs:

- Development: `/var/folders/6g/knf3j5qj5gb58v052n2p7zcc0000gn/T/mosaic-stage10-development-n8Aj7J` (`summary.json`, `server.log`, per-scenario `.log`); driver log `/private/tmp/stage10-development-final.log`.
- Production: `/var/folders/6g/knf3j5qj5gb58v052n2p7zcc0000gn/T/mosaic-stage10-production-NNQIPP`; driver log `/private/tmp/stage10-production.log`.
- Existing tests: `/private/tmp/stage10-unit.log`; final local units: `/private/tmp/stage10-local-unit-final.log`.
- Standalone baseline: `/private/tmp/stage10-legacy-baseline.log`.
- Explicit build: `/private/tmp/stage10-build.log`; final production prestart build is also captured in the production `server.log`.
- Earlier actual-checkout exploratory run: `mosaic-stage10-development-r8JTqw` had 13 successful scripts and 3 failures (approval intercept timeout, generic-form visibility, mutating geometry oracle). The focused fresh-store rerun `mosaic-stage10-development-Jnad0o` passed all 4 selected scripts, including native ownership. Final complete runs above supersede those results; issues are explained below.

No uncaught browser exceptions were observed in either successful final run. Normal login sends one login request; restoration sends one `/me`; socket counts stay at one per authenticated session and zero after logout; repeated tabs do not accumulate global listeners. The native ownership test observes no legacy template/controller/asset requests, even when all `/legacy/**` URLs are blocked. Browser snapshots confirm React-owned nodes, drafts and independent viewports survive the tested lifecycle. Synthetic pinch/wheel coverage does not claim physical hardware testing.


### Issues discovered while verifying

1. Duplicate sibling keys for Construction/Results could duplicate generic graph controls during phase changes. Their native keys are now distinct; imported and generic workflows pass.
2. Native composition initially treated generic games as if they had a private puzzle board, hiding the generic proposal form. Private-board visibility now requires actual puzzle events; add/remove/update UI and existing contract are retained.
3. Reading was initially omitted from post-setup native tab lists. The selector now matches the complete original role/phase arrays; an independent frozen original selector and native Reading navigation verify parity.
4. A first-frame zoom event could arrive before `useGraphViewport` established fit. The request now waits for first measurement. Later zoom remains pointer anchored; no fit baseline changes during active gestures.
5. Temporary tests still referenced removed window helpers, old generated asset URLs and prior `/private/tmp/mosaic-stage9` fixtures. They now use native DOM/cache readers or independent frozen oracles. No application shim was added to satisfy them.
6. The first checkout response-race run timed out waiting 5 seconds for an intercepted approval response while another browser suite was running; the subsequent isolated run passed all 15 checks without altering that timeout or application code. This remains recorded as an observed timing failure, not proof of a gameplay regression.
7. The original comparison geometry oracle initially mutated the live SVG and could perturb its own measurements. It now uses an unattached clone with frozen native rects and waits for native geometry convergence. Geometry algorithms were not changed to fit the test.

### Existing legacy browser baseline comparison

Unchanged `test/browser/lenses-lifecycle.spec.js`, invoked through `npm run test:browser -- test/browser/lenses-lifecycle.spec.js`, serves the **separate `server.js` standalone application**, not React. Stage 10: **1 passed, 2 failed, 0 skipped**, the same titles/lines/outcomes as Stage 8/9:

| Case | Result / root cause |
| --- | --- |
| line 5: teacher submissions and student graph/event/source lenses, zoom and pan | Pre-existing failure: expects “Initial proposal submitted”, whose status setter is commented out in the retained legacy proposal controller; later assertions are not reached |
| line 57: sample scoring/discussion/chat/owner approvals/hints/completion | Passed |
| line 109: shared graph visible arrows on first open `@known-defect` | Pre-existing hidden-layout/zero-arrow defect in the retained standalone shared renderer |

No old test or production rule was modified to turn these failures green. The full historical 28-case legacy browser suite was not rerun; historic 30/19 or 47/1 totals are different suites/environments, not current native migration counts. Stage 9's 265 native checks are also not directly identical: 7 global-bridge feedback browser checks were replaced by 7 scoped React feedback unit cases, and Stage 10 adds native ownership/asset/listener checks and a generic-form check. Counts below distinguish scenario scripts, assertions and unit tests.

## Limitations, integrity and next scope

- Native runtime ownership is complete for the active migrated application; retained standalone source files do not make its startup a wrapper. The unit-only host filename is intentionally retained for the unchanged existing test, not as a component.
- Historical JSON compatibility internals need stronger types/validation and more archived ZIP fixtures. The pure service remains one mechanical compatibility module rather than a new domain rewrite; splitting/tightening it should follow parity fixtures.
- Browser tests cover Chromium on this Mac, synthetic Ctrl/Cmd wheel/pinch and pointer paths. Physical trackpad/touchscreen gestures, Safari/Firefox, sustained classroom LAN/load behavior and pixel-perfect screenshot diffs are unverified. Screenshots of the existing student/teacher board and Results were inspected; no style source was changed.
- Successful remote semantic model inference is unverified; no network dependency or security bypass was introduced. Forced socket disconnect tests may emit expected Vite proxy disconnect diagnostics; browser exceptions/recovery are checked independently.
- Local regression tests are ignored and intentionally uncommitted per the request. They must be explicitly approved for promotion into versioned CI; a clean clone will not contain this local suite, but native application startup has no dependency on it.
- Backend rules, API contracts, schema, persistence, scoring, original style assets and real store are unchanged in Stage 10. Existing earlier-stage uncommitted changes were preserved. Generated frontend metadata is restored to its exact pre-stage bytes after verification.

Final integrity: real `data/game_store.json` SHA256 remains `dcdfca2a1c74da659ffd84c1851fe83fc7808f7274c919d3c9eae95df5c9df77`; Git HEAD remains `6c37388cf680879e923e43f11371767d616eb7d4`. All four generated frontend metadata files were restored byte-for-byte from the pre-stage backup, including the existing modified tsbuildinfo. The 35 Stage 10 source/config/report paths are the only changes from the fresh starting source manifest; all unrelated starting files, including prior-stage work, lockfile, backend/schema/domain and style sources remain byte-identical. Tests remain ignored and the index is unchanged. Owned test servers are stopped. No commit/push occurred.

**Recommended Stage 11 (not started):** approve/version the organized native regression suite and separate standalone baseline; tighten imported metadata contracts behind parity fixtures; make the standalone support decision before deleting its tree/test-only parser; add Safari/Firefox, physical-gesture and realistic classroom soak/load coverage. Keep backend-domain and PostgreSQL work separately scoped and approved.

## Rerun / manual checks

The repository used here is under `Projects`, not the absent configured `Desktop/All_Projects/React_framework_of_edugame` path.

```sh
cd /Users/alekhyaayinam/Projects/React_framework_of_edugame
nvm use
PERSISTENCE_DRIVER=json npm run dev
# Open http://localhost:5173
```

Stop development before starting the built application (both use backend port 8000):

```sh
PERSISTENCE_DRIVER=json npm start
# Open http://localhost:8000
```

For disposable manual testing, add `IMPORT_LEGACY_STORE=false LOCAL_STORE_PATH=/private/tmp/mosaic-stage10-manual-store.json` to either command. Use teacher / teacher123 and maya, liam or noah / student123 for seeded accounts. Import a story ZIP; use multiple browser contexts to join, place/connect/save/submit, inspect submitted graphs/lenses, rotate construction turns, undo/reset, discuss/correct/approve, inspect Results/Review, End Game, reopen Completed Games and reconnect/refresh. Reading remains available in every phase.

Local tests (stop app servers first):

```sh
npm test
./node_modules/.bin/vitest run --config test/migration-stage10/vitest.config.ts
node test/migration-stage10/run.cjs
node test/migration-stage10/run.cjs --production
# Optional focused rerun with its own fresh store:
node test/migration-stage10/run.cjs --only=races,generic-graph,lenses,native-ownership
# Separate unchanged standalone baseline, expected two known failures:
npm run test:browser -- test/browser/lenses-lifecycle.spec.js
```

Each native runner prints its artifact directory and retains server logs, per-scenario results, exact counts and a disposable store. It refuses to run if 5173/8000 is occupied, starts/stops only its own server process group, and never resets the real store. No commit, push or Stage 11 work was performed.
