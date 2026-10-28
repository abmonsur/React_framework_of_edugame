# Stage 11 — End-to-End Stabilization and Regression Verification

Verification performed October 28, 2026 on the actual checkout at `/Users/alekhyaayinam/Projects/React_framework_of_edugame`. The configured Desktop checkout path is absent. This stage stabilizes the existing native application; it does not migrate another architecture or add gameplay.

## 1. Baseline and working-tree integrity

- Branch: `main`; HEAD: `6c37388cf680879e923e43f11371767d616eb7d4`.
- Stages 1–10 are already uncommitted in this checkout. Starting status includes modified root/client migration files, native frontend modules, package scripts/lockfile and deleted obsolete loader entries. No starting work was reset, stashed, staged, committed, discarded or overwritten.
- A fresh SHA256 manifest of 275 existing tracked/nonignored untracked files is `/private/tmp/stage11-baseline.json`; full starting status is `/private/tmp/stage11-baseline-status.txt`. Deleted starting paths were recorded in that status. A separate backup preserves the four generated frontend metadata files, including the already-modified tsbuildinfo.
- Real `data/game_store.json` SHA256: `dcdfca2a1c74da659ffd84c1851fe83fc7808f7274c919d3c9eae95df5c9df77`.
- Read `docs/FRONTEND_STAGE_10.md` and inspected `main.tsx`, App/NativeScreens, SessionStore, API/realtime services, native puzzle/viewport/pointer/draft modules, submitted/comparison graphs, construction, chat/corrections/Results, root package scripts and the existing local fixtures.
- Architecture remains `BrowserRouter → SessionProvider → App → NativeScreens`. SessionStore owns identity/server game; feature hooks own local drafts and independent viewports. Socket.IO invalidates the actor-specific REST view; one nonstacking ETag poll remains. No legacy runtime, hidden DOM or global compatibility adapter was restored.
- Established Stage 10 baseline: 26 existing tests, 48 local unit cases, 278 native check groups per mode; selected standalone `lenses-lifecycle.spec.js` had 1 passed/2 failed. That selected suite was **not** a full standalone-suite result. Missing physical/browser/load coverage was explicitly carried forward.

## 2. Commands, environment and results

Environment: Apple M2, 8 GiB installed memory, macOS 26.5.2 ARM64; Node v22.23.4 selected via nvm path; installed Chromium 151.0.7922.34. Use `nvm use` before commands; a non-nvm shell may otherwise resolve the older system Node. PostgreSQL and Docker were not required.

| Verification | Passed | Failed | Skipped / not run |
| --- | ---: | ---: | --- |
| Existing `npm test` | 26 | 0 | 0 (21 engine, 4 backend including three-player Socket.IO, 1 existing parser) |
| Existing local Vitest transformations/feedback | 48 | 0 | 0 |
| Final development native browser check groups | 313 / 20 scripts | 0 | 0 |
| Final production native browser check groups | 313 / 20 scripts | 0 | 0 |
| Full retained standalone Playwright cases | 30 | 19 | 0 |
| Firefox / WebKit suites | — | — | Not performed: missing executables |
| Physical hardware gestures | — | — | Not performed; checklist below |

Per-scenario accepted counts (same in both modes):

| Scenario | Development | Production |
| --- | ---: | ---: |
| baseline-discussion | 24 | 24 |
| baseline-races | 15 | 15 |
| baseline-collaboration | 22 | 22 |
| baseline-collaboration-errors | 18 | 18 |
| baseline-generic-graph | 9 | 9 |
| baseline-private-board | 25 | 25 |
| baseline-comparison-edges | 11 | 11 |
| baseline-private-geometry | 22 | 22 |
| baseline-lenses | 27 | 27 |
| baseline-draft-recovery | 9 | 9 |
| baseline-screens | 18 | 18 |
| baseline-session | 14 | 14 |
| baseline-results-geometry | 19 | 19 |
| baseline-results-recovery | 3 | 3 |
| baseline-results | 23 | 23 |
| baseline-native-ownership | 19 | 19 |
| lifecycle | 16 | 16 |
| recovery-extra | 6 | 6 |
| accessibility | 8 | 8 |
| stress | 5 | 5 |


Counts distinguish unit/test-runner cases from named browser assertion/check groups. The local native runner uses 20 scenario scripts, not 313 separately registered Playwright tests. No assertion was deleted or weakened to change a failure into a pass.

The unchanged Stage 10 native baseline was first rerun on development and passed 278/278 checks. After the focused source fixes, the complete Stage 11 development run passed 313/313. An initial production run had 19 successful scripts and one session-fixture timeout after 13 successful checks: polling had already expired the identity before the test tried to click the now-disabled/hidden Refresh button. A Stage 11-local copy now permits either poll- or Refresh-driven expiry and retains the same revoked-token 401, visible login screen, zero live socket and no-exception assertions. The original Stage 10 script remains byte-identical. The local copy passed in development; the final complete production rerun is reported above. This was a fixture timing defect, not evidence of lost sessions or a gameplay regression.

Actual commands include `npm test`, the existing local Vitest config, `npm run dev`, and `PERSISTENCE_DRIVER=json npm start` (including its successful shared/frontend/backend/Prisma prestart build). Automated servers additionally set `IMPORT_LEGACY_STORE=false` and `LOCAL_STORE_PATH` to a fresh artifact directory. The standalone suite uses its existing fresh `GAME_STORE_PATH` and random-port fixtures. No automated run uses the real store.

## 3. Complete lifecycle coverage

The continuous `lifecycle.cjs` uses **one registered teacher and six registered students**, removes one connected student in setup, then follows the real phase sequence with five active students:

`setup → initial_proposals → collaborative_construction → scoring_discussion → corrections → final_results → completed listing/reopening`.

Teacher phase changes use the native Next Phase button. The test does not rearrange Discussion and Collaborative Construction to match the request's enumerated feature list. Supplemental scenarios use API setup only to prepare targeted conditions. One teacher-defined correction choice is seeded through the existing API to make owner approvals deterministic; request/approval/application still use the native UI and actual server-required owners.

| Required area | Automated evidence / perspective |
| --- | --- |
| Teacher registration/login; student authentication | Continuous lifecycle registers both roles; baseline screens/session check normal login, errors, expiry/restoration and isolated sessions |
| Create Game and story ZIP import | Native form/file upload; 2/5/15/60-event isolated ZIP fixtures; invalid ZIP/retry coverage remains |
| Joining, roster, names/colors, permissions | Six simultaneous student sessions, five after removal; live roster changes and removed actor workspace denial; baseline role/phase authorization |
| Private construction / argument placement / connections | Native keyboard placement plus baseline real pointer drag, replacement, invalid target, connector creation/disconnect/cancellation and image cases |
| Autosave and restoration | Native save/refresh, failed-save/retry and draft privacy; duplicate saved-tab recovery; local draft/gesture guards |
| Initial Proposals | Five boards double-click submission with exactly one accepted proposal per double-click; saved metadata preserved |
| Individual submitted graphs | Teacher review/native SVG and student own submission; snapshots/privacy covered separately |
| Graph / Event / Source-Evidence lenses | Student switches all three; baseline geometry/evidence/selection checks verify actual content and independent viewports |
| All Submissions | Teacher five-player review plus three-contributor conflict graph with 720 paths; attribution/colors/endpoints remain covered |
| Collaborative Construction / turns | Server rejects out-of-turn request with actual turn-conflict 409; one accepted revision rotates the turn and updates all actors |
| Recent Moves / undo / reset | Continuous live Recent Moves plus unchanged baseline construction/error scenarios for attribution, undo/reset and delayed acknowledgements |
| Discussion/chat | Five-student/teacher synchronization, failures, unread/scroll behavior, retained unsent draft, privacy across login identities |
| Corrections / approvals | Native request, actual required owner approvals, one application; baseline tests also cover unauthorized approval, duplicate pending request, hints/penalties and late responses |
| Teacher Review | Native five-event Review; imported geometry/scene/review regressions in the existing suite |
| Results/scoring | All roles read server F1 and final Team score; baseline result fields/missing data/correction integration; no frontend score formulas added |
| Completion / completed-game reopening | Teacher End Game and completed listing reopen; students recover completed Results on refresh |
| Logout / restoration | Auth/session baseline and continuous final refresh/logout; duplicate-tab and same-identity chat-draft relogin coverage |

## 4. Multiplayer and authorization

- Minimum teacher/two-student sessions are exceeded in the continuous case; five students remain connected during phase transitions, proposals, construction, chat, corrections and Results.
- `recovery-extra.cjs` issues two simultaneous same-actor/same-revision construction requests. Observed statuses are one **200** and one **409**, exactly one revision increment and one Recent Moves record.
- Baseline backend integration authenticates three Socket.IO clients, accepts one authoritative graph operation, rejects stale revisions and recovers state. Native browser tests verify reconnect/rejoin, missed invalidations and REST recovery rather than applying room-wide actor data directly.
- One live Socket.IO connection is asserted per authenticated browser tab; logout reduces it to zero. A duplicated browser tab legitimately has its own connection; this is not a duplicate connection inside one mounted application.
- Player removal, teacher-only phase controls, invalid phase/body/authorization requests, roster changes and connected-client transitions are covered. The actual backend status/error contracts are preserved; an early new test assumed 403 for out-of-turn construction and was corrected to the observed/source-defined 409 turn conflict.
- Frontend pending locks prevent accidental double-click writes. Construction revisions prevent duplicate accepted turns. Chat messages and private proposals still permit deliberate repeated sends/resubmissions under existing contracts; this does **not** establish global idempotency for arbitrary repeated HTTP requests or lost acknowledgements. Adding general idempotency keys would require separately approved API/backend work.

## 5. Graph interaction verification

Unchanged baseline pointer/geometry scenarios remain part of both complete native runs:

- Argument drag at fitted/intermediate/maximum zoom; valid/invalid releases, semantic wrong-but-legal placements, replacement/removal, scroll while dragging and native previews.
- Connector creation, shared-card anchors, cancellation via Escape/pointer cancellation/lost capture/blur; provisional shared edits and remote-update reconciliation.
- Original geometry oracle for endpoints, Bézier controls/midpoint labels, arrow directions and contributor-specific paths, including conflicts and SVG marker attachment.
- Node/candidate/recent-move highlighting, player colors and neutral conflict wrappers.
- **0% = fitted**, **100% = 1.5× maximum**, Reset = fitted. Pointer-anchored Ctrl/Cmd-wheel, normal scrolling, pan capture/release and synthetic pinch paths.
- Resize/remote refresh during card/connector gestures preserves dimensions, zoom baseline, DOM identity and draft. No unexpected refit is observed in those targeted cases.
- Independent private/shared/submitted/lens/Results viewports; hidden/reveal, route/history, refresh and separate identity behavior.
- Event-count variation: 2, 3, 5, 15 and 60 events across cases. The large case has 240 argument slots, three submitted contributors and one deliberate conflict; 720 attributed paths render.

“No jitter” means the tested geometry/dimension/identity invariants passed. It is not a claim about every hardware/browser/frame-rate condition.

## 6. Refresh, failure and recovery

Covered: page reload, deep links, Home/My Games/browser history, room rejoin, offline/online recovery, failed API writes, delayed GET/write acknowledgements, connected phase transitions, logout/login and browser-tab duplication. New duplicate-tab testing opens a real same-origin popup (copied sessionStorage), restores a saved private board, observes later sibling progress in a **clean** tab, and closes the duplicate.

Saved/unsaved draft tests remain local to their owner; active edits and viewport/gesture state are not replaced by older snapshots. Unsent chat survives same-identity relogin and is absent under another identity. Existing feedback is transient scoped status/toast, not a free-text feedback form or persisted feedback draft; its identity clearing/timers are tested by the 7 existing feedback units. No fictional feedback persistence feature was introduced.

Concurrent **dirty edits by the same user in multiple duplicated tabs** are not verified as a conflict-free collaborative workflow. Private progress has no revision/idempotency contract comparable to construction; do not infer a multi-tab editing guarantee from clean-tab recovery. A stronger guarantee requires a separately approved ownership/conflict policy.

## 7. Cross-browser verification

| Engine | Actual result |
| --- | --- |
| Chromium | Installed 151.0.7922.34; complete native and standalone automated runs executed |
| Firefox | Launch attempted; executable missing at `~/Library/Caches/ms-playwright/firefox-1538/firefox/Nightly.app/Contents/MacOS/firefox`; suite not run |
| WebKit | Launch attempted; executable missing at `~/Library/Caches/ms-playwright/webkit-2336/pw_run.sh`; suite not run |
| Physical Safari / Firefox / other devices | Not tested |

No engines were downloaded or dependencies changed. Missing-engine suites are **not performed**, not fabricated per-case “skipped” counts. Cross-engine differences in pointer capture, wheel events, drag accuracy, geometry/font measurement and layout remain unknown. Automated WebKit, even if installed later, would not count as physical Safari verification.

## 8. Reproducible performance measurements

| Events / arguments | Mode | Import/join/phase setup ms | API-refresh-to-graph ms | Zoom roundtrip range ms | Connector start/cancel ms | Teacher observes proposal ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 2 / 8 | Development | 367.1 | 145.0 | 32.8–33.5 | 52.6 | 42.1 |
| 15 / 60 | Development | 548.1 | 204.2 | 33.2–50.1 | 54.8 | 127.9 |
| 60 / 240 | Development | 989.9 | 275.0 | 33.1–66.7 | 124.6 | 77.6 |
| 2 / 8 | Production | 331.5 | 86.5 | 32.0–34.4 | 49.2 | 41.0 |
| 15 / 60 | Production | 338.1 | 184.1 | 32.5–34.4 | 50.3 | 45.9 |
| 60 / 240 | Production | 411.3 | 139.7 | 32.1–51.0 | 54.6 | 61.0 |

| 60-event, 3-contributor aggregate / 30 cycles | Reveal ms | Heap before / after bytes (forced GC) | DOM nodes before / after | JS event listeners before / after |
| --- | ---: | --- | --- | --- |
| Development: 720 attributed paths | 451.6 | 42,573,924 / 44,208,372 | 29,200 / 29,206 | 1308 / 1308 |
| Production: 720 attributed paths | 311.9 | 22,756,388 / 22,893,868 | 29,195 / 29,201 | 1305 / 1305 |


Methods: `helpers.cjs` generates deterministic 2/15/60-event ZIPs. `stress.cjs` imports/joins/phases through UI/API, POSTs a complete existing progress snapshot, clicks native Refresh and waits for all clusters/paths plus two animation frames. Control timing includes Playwright protocol/DOM observation and two frames; the first 0% control value can be a no-op. Connector timing measures pointer start/move/Escape cancellation, not a complete human drag. Proposal latency ends when the teacher's authoritative REST view observes the proposal; it is not a pure Socket.IO wire-latency measurement.

All figures are wall-clock observations from one accepted sequential run per mode on this Mac. There are no invented performance budgets or pass thresholds, no percentile/load-test claims, and no optimization without a reproduced cause. Forced-GC heap samples use Chromium CDP before/after 30 view cycles. A small positive heap/DOM delta is not sufficient to diagnose a leak; stable listener counts and short-run geometry stability do not establish long-term classroom soak reliability.

The stress scenarios ran after other scenario browsers closed; no second browser suite was deliberately run concurrently with their measurement interval. These are local-machine tests, not realistic LAN/server-capacity benchmarks.

## 9. Accessibility and responsive inspection

**Automated passed:** keyboard event insertion/argument selection/placement; a visible default focus outline on the target; native dialog name, initial focus, Escape and focus return; explicit names for generic proposal controls; error/status announcements exercised in the existing screens/requests; 1440/768/390 student private-board dimensions, 390 teacher chrome/phase-help bounds. Student badge/tab contrast samples are recorded (for example badge 5.55:1, tabs 8.33:1 in the development run). These samples do not certify full WCAG conformance or all state/color/background combinations.

**Visual inspection actually performed:** inspected the generated 390px teacher screenshot after the fix. Header/navigation/control wrapping, bounded phase help, green theme and proposal pane remain visible. Existing native pointer/graph checks are automated; no physical mouse/trackpad gameplay session was performed by a human in this stage.

**Remaining accessibility gap:** private relation labels expose focusable button roles but have pointer-down connector handlers without a corresponding keyboard connector-creation action (`PuzzleBoard.tsx`, `usePuzzlePointer.ts`). Keyboard card placement is supported; full keyboard-only connector creation is not established. Adding a clear keyboard connection-selection interaction requires a separately approved interaction scope; no new gameplay interaction was invented here. This prevents an unqualified accessibility sign-off.

Responsive testing does not cover every Results/lens/chat state at every narrow width. A complete screen-reader, focus-order, contrast and mobile-browser audit remains to be done.

## 10. Verified defects fixed

| Defect / reproduction | Cause | Smallest retained fix | Verification |
| --- | --- | --- | --- |
| Open Login/Register: dialog has no accessible name | Heading was not associated with native dialog | `AuthenticationScreen.tsx`: `aria-labelledby="mpAuthDialogTitle"` and heading ID | Browser exposes Login dialog by role/name; normal teacher/student registration/login and session cases still pass |
| Open Login by keyboard, press Escape: focus leaves the opener | Conditional dialog unmount had no explicit close/focus cleanup | Scoped `useLayoutEffect` captures dialog and closes it on cleanup; opener button ref restores focus if connected | Accessibility scenario explicitly checks focus return; baseline auth/expiry/logout/restoration scenarios |
| Open generic proposal form: select/input controls lack explicit labels | Native form had placeholders or no name association | `GenericProposalForm.tsx`: six `aria-label` attributes; field order/payload/design unchanged | Browser audit has no unlabeled controls; generic submission and existing gameplay tests |
| At 390px header/phase help pushes document to about 590–596px | Header auto minimum widths, two-column game header and popover anchored to icon wrapper | `migration.css`: native `#root` rules only below 600px; wrapping/one-column sizing and row-anchored bounded popover | Student document width now 390; teacher controls and open help within 390; desktop/tablet/geometry regressions pass |

These were present at the fresh Stage 11 baseline and discovered by added checks; they are not changes to game rules, scoring or persistence. A first CSS correction still left a 501px popover overflow; the final row anchor resolves it. Each fix is covered by local browser assertions and exercised in development and production.

## 11. Historical standalone failures — all 19

The complete unchanged standalone suite has **49 cases: 30 passed, 19 failed, 0 skipped**. It serves `server.js` and root `dist/`, not the React application. It was executed before any standalone diagnostic experiment. Source/style changes retained by Stage 11 are native-only; all retained standalone sources match the fresh starting manifest after investigation.

| Case | Observed failure and classification |
| --- | --- |
| `fit-relative-zoom.spec.js:42`, Graph/Event fit baseline | Fails in `fixtures.js:213` waiting for event-1 placement, before lens assertions. Likely fixture phase/readiness race: helper selects click-versus-drag from a DOM class before waiting for the student's phase render. The analogous new accessibility fixture needed an explicit student-phase wait. Lens behavior is not disproved by this blocked precondition; root cause in this exact historical case is not fully established |
| `lenses-lifecycle.spec.js:5`, teacher submissions/student lenses | Missing “Initial proposal submitted” status; controller setter is commented out at `client/multiplayer/proposals.js:156`. Later lens assertions not reached |
| `lenses-lifecycle.spec.js:109`, first-open shared arrows `@known-defect` | Genuine retained standalone defect: `d="M 0 0 C 0 0, 0 0, 0 0"`; hidden-layout measurement in `client/graphs/shared.js` renderGraph/drawGraphEdges, no successful visible remeasurement. Native shared/Results geometry tests pass separately |
| `puzzle-construction.spec.js:5`, import/private submission/resubmission | Same commented submit-status assertion; later checks blocked |
| `remote-focus.spec.js:37`, remote event/connection pan-first | `inside()` full-visibility expectation fails. Current fixed collaborative grid intentionally suppresses automatic focus in `shared.js:focusRemoteGraphContent`; old free-position auto-focus assumption conflicts with retained stable-grid behavior |
| `remote-focus.spec.js:69`, visible event does not adjust | Same full-visibility/fixed-grid contract mismatch in setup |
| `remote-focus.spec.js:101`, oversized fitting focus | Expects automatic fit/reveal; current fixed grid deliberately retains viewer position |
| `remote-focus.spec.js:118`, selected proposal additions | Retained standalone selected-preview reveal fails `inside()` at line 149. Unresolved presentation/test-contract discrepancy; full root cause is not confirmed |
| `remote-focus.spec.js:174`, oversized remote loose connection | Same fixed-grid automatic-fit expectation; current controller explicitly skips it |
| `remote-focus.spec.js:188`, preview after active pan | Retained selected-preview reveal fails `inside()` at line 211; unresolved as above |
| `submission-attribution.spec.js:89`, 1 contributor | Missing commented submit-status precondition; attribution assertions not reached |
| same `:89`, 2 contributors | Same |
| same `:89`, 3 contributors | Same |
| `submission-attribution.spec.js:178`, same slot/different values | Same |
| `submission-attribution.spec.js:206`, large relationship bundle | Same |
| `submission-attribution.spec.js:254`, WHEN/PATIENT endpoints | Same |
| same `:254`, mixed consensus/conflict | Same |
| same `:254`, Event 4 Maya/Noah conflict | Same |
| `submission-attribution.spec.js:384`, initial All Submissions fit | Same |

Thus 11 failures stop at the commented status message, 4 concern fixed-grid autofocus assumptions, 2 concern selected-preview reveal, 1 is a setup/placement failure and 1 is the known zero-arrow defect. No tests were deleted, disabled or weakened. Re-enabling the old status string with development/off-graph notes could reveal information; the product decision to restore a safe acknowledgement versus retire obsolete status assertions was not assumed. Restoring free-position automatic fitting would conflict with the stable-grid interaction contract and was not done merely to satisfy tests.

The preview investigation identified inconsistent selected-preview zoom keys, but a small key-normalization candidate did not make the two unchanged preview tests pass. That candidate was removed exactly, the original source hash verified, and standalone assets rebuilt. No speculative fix was retained. Their dedicated investigation log records **0 passed/2 failed**; this is not a new regression introduced by Stage 11.

The current full 30/19 result reproduces the previously reported 49-case migration-suite total. The older 47/1 report had a different case count/environment/branch; it is not a controlled comparison and cannot alone attribute failures to migration. Two failures were already demonstrated by Stage 10's selected three-case suite. The other 17 are newly **documented at Stage 11**, not newly introduced by its native-only fixes. Where a root cause remains inferred or unresolved, the table says so.

## 12. Remaining limitations and decisions

- Firefox/WebKit are unavailable; physical Safari/trackpad/touchscreen verification and realistic classroom LAN/soak/load testing remain outstanding. Five active students on one Mac is not classroom capacity certification.
- Full keyboard connector creation and a full accessibility audit remain outstanding.
- Two standalone preview discrepancies and the known zero-arrow renderer defect remain; safe status acknowledgement and legacy autofocus/test-contract decisions need explicit scope. Standalone source and semantic/lexical checking remain intact; exact/fallback paths pass in native isolated-module regression checks, successful external model inference is unverified.
- Concurrent dirty same-user tabs and general request idempotency are not guaranteed by current contracts; stronger guarantees require explicit policy/API work.
- Historical imported metadata compatibility still contains broad internal JSON types, unchanged from Stage 10; no architecture/type overhaul was attempted.
- No native gameplay/scoring regression was reproduced in the accepted final coverage. The first production expiry timeout is an explicitly documented fixture race, not silently omitted.

## 13. Files changed and local test locations

Retained application changes only:

1. `frontend/src/components/AuthenticationScreen.tsx` — dialog name, native close/focus-return lifecycle.
2. `frontend/src/components/GenericProposalForm.tsx` — accessible labels only.
3. `frontend/src/styles/migration.css` — scoped narrow-layout corrections only.
4. `docs/FRONTEND_STAGE_11.md` — this report.

Ignored/local additions: `test/migration-stage11/{run.cjs,helpers.cjs,README.md,scenarios/*}`. The runner reuses the 16 original Stage 10 scenarios unchanged except that it selects its own local `session-stable.cjs` copy for deterministic expiry timing. It adds continuous lifecycle, recovery-extra, accessibility and stress. Existing application tests, Stage 10 local files, package dependencies, lockfile and `.gitignore` are unchanged in Stage 11. No production code imports temporary tests.

Accepted native artifact directories:

- Development: `/var/folders/6g/knf3j5qj5gb58v052n2p7zcc0000gn/T/mosaic-stage11-development-AW5r4J`; driver `/private/tmp/stage11-final-development.log`.
- Production: `/var/folders/6g/knf3j5qj5gb58v052n2p7zcc0000gn/T/mosaic-stage11-production-yO5xTo`; driver `/private/tmp/stage11-final-production-2.log`.
- Each directory contains `summary.json`, `server.log`, per-scenario `.log`; new scenarios also write structured `.json` metrics. Narrow teacher screenshots are in these directories.
- Initial native baseline: `/private/tmp/stage11-baseline-development.log` (278 checks).
- Existing tests: `/private/tmp/stage11-unit-final.log`; local units: `/private/tmp/stage11-local-unit.log`.
- Full 49-case standalone log with every failure: `/private/tmp/stage11-standalone-full.log`.
- Standalone preview investigation: `/private/tmp/stage11-preview-investigation.log`; restored-source asset build: `/private/tmp/stage11-standalone-restored-build.log`.
- Original first production session-fixture failure: `/var/folders/6g/knf3j5qj5gb58v052n2p7zcc0000gn/T/mosaic-stage11-production-tx1Ced/baseline-session.log`; corrected development expiry rerun: `/private/tmp/stage11-expiry-development.log`.
- Earlier accessibility failures/diagnostics: `/private/tmp/stage11-extended-development-2.log`, `/private/tmp/stage11-responsive-development.log`, `/private/tmp/stage11-responsive-development-2.log`; successful targeted check `/private/tmp/stage11-accessibility-final-development.log`.

The legacy full-run error stacks are retained in its log. Its default Playwright `test-results/` directory was subsequently reused by the two-case investigation; do not assume all old screenshot/trace paths listed in the full-run log still exist. Native structured artifacts above are retained independently.


## 14. Rerun commands

```sh
cd /Users/alekhyaayinam/Projects/React_framework_of_edugame
nvm use
npm test
./node_modules/.bin/vitest run --config test/migration-stage10/vitest.config.ts
# Stop any app server first; the runner refuses occupied 5173/8000 ports.
node test/migration-stage11/run.cjs
node test/migration-stage11/run.cjs --production
node test/migration-stage11/run.cjs --only=baseline-session,lifecycle,recovery-extra,accessibility,stress
# Separate standalone baseline; expected 19 failures at this baseline:
npm run test:browser
```

Manual application startup (development and production share backend port 8000; stop one before starting the other):

```sh
PERSISTENCE_DRIVER=json npm run dev
# http://localhost:5173
PERSISTENCE_DRIVER=json npm start
# http://localhost:8000
```

For manual disposable testing add `IMPORT_LEGACY_STORE=false LOCAL_STORE_PATH=/private/tmp/mosaic-stage11-manual.json`. Seeded local accounts are teacher / teacher123 and maya, liam or noah / student123. Keep existing data paths untouched. Native runner artifacts include separate JSON stores, server logs, per-scenario logs/JSON and summary counts. Servers started by the runner are stopped by its owned process-group cleanup.

## 15. Manual macOS hardware checklist

All rows below **require manual verification**. Synthetic coverage is listed separately and does not count as physical execution.

| Physical check | Automated evidence available | Manual status |
| --- | --- | --- |
| Trackpad pinch at private/shared/submitted/lens/Results views | Ctrl-wheel synthetic pinch path and anchor checks | Not performed |
| Ctrl/Cmd + physical wheel | Synthetic modifier/wheel events | Not performed |
| Pointer-anchored zoom near viewport edges | Coordinate invariance assertions | Not performed |
| Two-finger scrolling in page, sidebars and graph | Native/synthetic scrolling assertions | Not performed |
| Drag a card while scrolling with trackpad/wheel | Automated pointer drag + scrolling | Not performed |
| Connect nodes at 0%, intermediate and 100% | Automated pointer/geometry cases | Not performed |
| Resize browser while dragging/connecting | Automated viewport resize and frozen-baseline checks | Not performed |
| Switch graph views and return without viewport reset | Automated independent viewport/DOM identity checks | Not performed |
| Repeat on actual Safari and Firefox | Engines unavailable; no physical tests | Not performed |

Use a disposable store, two student browser profiles and one teacher profile. Record browser/OS/device, expected and actual pointer location, zoom percentage, scroll and any jitter/errors for each row. Do not mark these passed from this report alone.

## 16. Integrity and recommended Stage 12 scope

Final integrity verification: the real store SHA256 and Git HEAD match the starting values above. All pre-existing source files except the three explicitly listed native fix files remain byte-identical to the fresh manifest. Those three files match the tested patch sources; `docs/FRONTEND_STAGE_11.md` is the only new nonignored source/report file. The experimental standalone change was removed and its baseline hash restored; standalone checker, domain/scoring, API/schema/persistence, package files, old tests and style sources are unchanged. Four generated frontend metadata files are restored to exact pre-stage bytes. The index remains empty/unchanged, owned test servers are stopped, no commit/push occurred, and Stage 12 has not started.

Recommended next scope, **not started**: install/approve Firefox and WebKit verification environments and execute the hardware checklist; approve a keyboard connector interaction and complete accessibility audit; decide retained standalone status/autofocus support before changing old behavior/assertions; investigate the two standalone preview cases and zero-arrow renderer in a separately scoped compatibility fix; approve durable CI versioning of the local suite; perform realistic multi-machine classroom soak/load measurements and define evidence-based budgets. Any broader idempotency, multi-tab conflict or backend/API changes require separate approval.
