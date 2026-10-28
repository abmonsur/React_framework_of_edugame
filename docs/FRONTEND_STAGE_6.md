# Stage 6 — Native submitted graphs and comparison lenses

## Scope and outcome

React now owns the submitted-graph gallery, teacher master/detail review, Graph Lens, Event Lens,
Source/Evidence Lens, All Submissions, contributor legends/cards/lanes, and their viewport controls.
Collaborative Construction, discussion, corrections, Results, scoring rules and backend APIs remain on
existing implementations. There is no new Socket.IO connection, polling controller, proposal payload,
database model, persistence driver, dependency, or backend change.

## Audit and reference behavior

Compared the six legacy modules below with `refactor/modular-structure`, commit
`94dd468a697310409ad7f6375488701f85b80973`, in UI_educational_game. Before implementation all six were
byte-identical to that original checkout:

- `client/graphs/submission.js`: normalization, exact/selected layouts, SVG lane routing and viewport policy.
- `client/comparison/model.js`: alternatives, edge comparison identities/statuses and evidence matching.
- `client/comparison/submissions.js`: latest submissions, placement groups, conflict counts and aggregate layout.
- `client/comparison/graph-event.js`: contributor legends, Graph/Event node layout and event selection.
- `client/comparison/source.js`: source ranking, snippets, limits and missing-evidence states.
- `client/comparison/controller.js`: role/phase visibility, alternative selection and lens composition.

Important differences from the Stage 5 private graph:

| Behavior | Private board | Submitted/comparison views preserved in Stage 6 |
| --- | --- | --- |
| Authority | Editable `usePuzzleDraft` snapshot | Read-only submitted metadata; rendering never writes progress |
| Events | Private placement state | Individual review includes placed empty events; aggregate includes only placement-group events |
| Layout | Fixed initial-proposal grid | Exact snapshot coordinates where applicable; selected review uses the existing ordered event sequence |
| Arrows | Initial-grid agent arrows reverse toward action | Submission arrows retain original action-to-argument direction |
| Connections | Private target/card anchor | Submitted connected-card anchors; aggregate lanes attach to each actual conflict card |
| Fit | Private grid/solution policy | Selected review fits first cluster width; aggregate fits all measured nodes and positioned labels; Graph/Event fit fixed layout dimensions |
| Attribution | Private draft | Identical `(slotId,pieceId)` contributions group; distinct values stay separate; edges also distinguish source, target AND label |

Existing individual review deliberately presents the selected event sequence rather than the raw free
canvas coordinates; exact snapshot layout remains available for the teacher setup/gallery path. This
matches the original selectedReview distinction and never changes stored positions.

## Components, hooks, and ownership

`SubmissionGallery`, `TeacherSubmissionReview`, `SubmissionGraph`, and the shared `SubmissionBoard`
render native JSX. Teacher roster counts, selected student, empty/submitted states, edge details,
existing score display, and Score/Rescore controls are preserved. Those controls delegate to the
existing scoring command; the scoring algorithm and Results workspace were not migrated.

`GraphLens`, `EventLens`, `SourceLens`, `AllSubmissionsView`, `ContributorLegend`, `ContributorNames`,
and `AggregateEdges` render native HTML/SVG. No native component injects legacy HTML or invokes a
legacy DOM builder from an effect. Images and Not specified values reuse the native puzzle components.

Stage 5 `GraphCanvas`, `GraphEdge`, `GraphNode`, `GraphViewport`, and `ZoomControls` are reused and
extended with generic SVG/viewport variants. Private-board defaults retain their original IDs, classes
and behavior. There is one native graph-component family, rather than a separate legacy-renderer wrapper.

`useSubmissionGeometry` batches cached rectangle reads and derives paths/labels without DOM writes.
`submissions/geometry.ts` uses the Stage 5 typed anchors/curves and ports the original contributor-normal
offsets, stacked agent/time conflict corridors, and generic comparison curve formula unchanged.
The lower-card corridor prevents crossing upper conflict cards; lane offsets move control points while
keeping endpoints fixed. Aggregate labels retain the original midpoint rule; individual labels use the
cubic midpoint.

`client/comparison/react-adapter.js` is explicitly a **read-only data compatibility dependency**. It
reuses existing normalization, latest-submission selection, grouping, sorting, evidence ranking and
label helpers. It exports no DOM-rendering command. This avoids changing comparison semantics while
Stage 6 moves render/state ownership into TypeScript. These domain helpers remain JavaScript and will
need a later parity-tested domain extraction before legacy removal.

`legacy-loader.ts` replaces the submission-list and lens slots; `ownsSubmissions` prevents the legacy
proposal/comparison controllers from rebuilding them. Legacy renderer scans, score decoration scans,
and the shared-graph resize callback explicitly exclude native submission elements. Existing standalone
legacy consumers retain their old paths. The resize guard changes ownership only, not collaborative
layout or game mechanics.

A focused frontend guard in `scoreProposal` rejects the application of a delayed response after the
current game or authenticated token changes. The request still reaches the existing endpoint once;
its result cannot reopen an old game. This was exercised by holding the HTTP response while opening
a different game. A second production-only timing reproduction showed that an old game's
socket refresh/poll could abort the new route's pending fetch. `client/session/games.js:routeAllowsGame`
now rejects mismatched native-route reads both before aborting an existing request and before adopting
a response. A deterministic test holds the new-game response, dispatches the old-game change event,
and verifies the new selection still completes. Standalone legacy navigation is unchanged.

## Attribution and filtering

- All Submissions uses latest submission per player and the original placement normalization/fallbacks.
- Identical slot/piece pairs group into one card with multiple contributor lanes and dots/names.
- Different values remain distinct neutral cards; no conflicting wrapper inherits another value's color.
- Full/partial/single classes use the number of submitted players, matching the original denominator.
- Player-colored lane stroke, marker fill, legend and contributor dots share the existing player-color helper.
- The original four-parallel-path cap remains; all contributors are still listed. Six-player coverage
  verifies the cap and complete contributor names.
- A graph edge identity includes label as well as endpoints. Generic fallback tests cover two different
  relationships between the same nodes; neither is merged away.
- Individual review retains a placed event with zero filled slots. Aggregate event filtering remains
  limited to events represented in placement groups. Event Lens retains the original submitted event list,
  including events without contributions.
- Source Lens retains comparison statuses, keyword/event matching, score ordering, snippet lengths,
  up-to-eight relationships, up-to-three sources per relationship, and explicit missing-evidence states.
  JSX escapes source/evidence text. No evidence is fabricated.
- Prediction and Context lenses were not introduced.

## Viewport and selection preservation

`useGraphViewport` uses Stage 5 fit-to-max interpolation and focal-point math. Each user/game/view has
independent sessionStorage metadata: individual submission, selected teacher/player review, Graph Lens,
Event Lens plus event ID, generic fallback and All Submissions. No viewport cache is a graph authority.
Teacher/player selection, event selection, lens selection and Source alternatives are React state,
with best-effort sessionStorage recovery. Server updates do not reset them.

0% means fitted view; 100% means 1.5x maximum; Reset means fitted view. Reset was added to the migrated
comparison controls because it is explicitly required by Stage 6; the original Graph/Event/aggregate
controls only supplied +/- and a slider. Existing control classes/themes are reused.

The aggregate first fit waits for labels to be positioned, matching the legacy measurement sequence.
A copied three-player fixture produced exactly the same native/legacy fitted scale,
`0.7614871799982063`. Contributor paths were also compared numerically with the original renderer on
identical measured layouts; all matched and their endpoints attached to the actual cards.

Plain wheel scrolls, Ctrl/Cmd-wheel/pinch uses the existing exponential zoom policy, pointer anchoring
respects browser scroll bounds, and pointer pan has capture, Escape/blur/cancel/lost-capture cleanup.
Pan suppresses the ensuing card-selection click, retaining the original review behavior. Canvas sizing
is deferred during an owned pan. Hidden viewports keep their last valid scroll/measurements; observers,
RAF callbacks, wheel/keyboard/blur listeners and short click-suppression timers are cleaned up.

Graph/Event views stay mounted when switching lenses. Event-specific viewports remount only when
switching event identity and recover their own cached state. New proposal data for a selected player
retains that player's viewport and fit baseline.

## Verification

Verified on macOS Apple Silicon, Node `v22.23.4`, with JSON-only isolated stores under `/private/tmp`.
No PostgreSQL or Docker was required. Both development (5173) and production (8000) served React and
Express successfully. `npm start` ran the complete build plus Prisma Client 6.19.3 generation.

| Verification | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Existing `npm test` (engine 21, backend API/Socket.IO 4, frontend 1) | 26 | 0 | 0 |
| Temporary frontend suite (existing 1 + draft 17 + Stage 5 geometry 24 + Stage 6 geometry 30 + evidence 2) | 74 | 0 | 0 |
| Native scenario checks, development | 126 | 0 | 0 |
| Native scenario checks, production | 126 | 0 | 0 |
| Selected existing legacy browser suites, Stage 6 | 15 | 13 | 0 |
| Identical legacy suites, saved Stage 5 baseline | 15 | 13 | 0 |

The frontend unit rows overlap by one existing test; do not sum them. Native counts are assertions grouped
into temporary browser scenario scripts, not the standalone legacy Playwright suite's test count. They
cover 88 prior native checks, 27 submitted/lens checks, and 11 generic/viewport/delayed-response checks.
The final extraction of the identical generic curve into typed code was additionally verified by six
reference parity cases and rerunning the generic browser checks in each mode. After the route-race fix, the complete native
scenario set was rerun in both modes.

Native checks include private draft/placement/connector stability, teacher and student sessions, one
socket per session, reconnect/rejoin/state recovery, all native screens, phase controls, teacher review,
three-player identical/conflicting placements, six-player generic lanes, source evidence, payload
immutability, independent zoom/scroll, refresh, multiplayer refresh, and delayed score response ownership.
No browser exceptions occurred in successful native runs. Missing evidence and unsafe source markup
were also checked in isolated native rendering tests.

Visual verification used a copy of the isolated store on the unchanged Stage 5 legacy server at 8001,
with the same game, players and submitted payloads. Native and legacy screenshots were inspected.
The initial aggregate fit discrepancy found during this comparison was fixed before final verification.
No CSS redesign or dependency change was made.

### Legacy baseline failures

The exact failed-test identities match between Stage 6 and Stage 5; this is not merely an equal count.
The expanded suite is larger than Stage 5's selected 12-test run, so its 13 failures must not be compared
against that earlier 2-failure count as a migration regression.

| Test / generated cases | Count | Verified failure and classification |
| --- | ---: | --- |
| `fit-relative-zoom.spec.js:42` | 1 | Fixture cannot find private event-1 cluster before Graph/Event lens assertions. Pre-existing; fixture/phase readiness remains the likely cause. |
| `lenses-lifecycle.spec.js:5`; `puzzle-construction.spec.js:5`; `submission-attribution.spec.js:89` (1/2/3 contributors), `:178`, `:206` (puzzle), `:254` (three placement cases), `:384` | 11 | Wait for `#mpStatus` containing "Initial proposal submitted". Its `setStatus` call in `client/multiplayer/proposals.js` is already commented out. These tests stop before their later graph/lens assertions. Same baseline failures; checked-in tests were not changed. |
| `lenses-lifecycle.spec.js:109` (`@known-defect`) | 1 | Legacy sample shared graph has `M 0 0 C 0 0, 0 0, 0 0` arrows when first shown. Pre-existing Collaborative Construction/shared-renderer defect, outside Stage 6. |

The legacy suites exercise `server.js` and its standalone renderer. Native scenarios exercise Vite/Express
and built React/Express. They are distinct environments, intentionally reported separately.

Temporary harness issues corrected during development: phase prerequisites for Lenses, CSS hex/rgb
normalization, the original server's My Games navigation, a
missing `.argument-node` class in a unit fixture, and scroll-clamping expectations for a small generic
graph. No application/test semantics were changed to conceal these setup errors.

## Remaining dependencies, limitations, and Stage 7

No new regression was observed in verified paths. Physical Apple touchpad feel and Safari-specific
gesture behavior remain manual checks; browser pinch coverage uses synthesized wheel events. Session
storage recovery is best effort and is scoped to the browser tab, not synchronized across devices.
This was targeted verification, not a complete cross-browser or long classroom soak test.

Legacy dependencies retained intentionally: comparison/submission data normalization and evidence
helpers, puzzle ordering/distractors, teacher Solution Board's separate Study/Review island,
Collaborative Construction renderer and controls, discussion/chat, corrections/Results and the legacy
domain engine. Stage 6 teacher *submission review* is native; the teacher *solution-study review* is a
different view and remains legacy.

Recommended Stage 7: native Collaborative Construction with authoritative existing Socket.IO revisions,
room/reconnect recovery, turn/owner controls, undo/reset, incoming-update interaction guards and independent
viewport state. Address the baseline hidden-panel arrow defect with reproduction/parity coverage during
that approved work. Keep backend rules, proposal/scoring semantics, and persistence unchanged. Promote
stable native scenario/parity tests into maintained suites in the later testing stage; keep this stage's
temporary harnesses outside the checkout. Do not remove remaining legacy modules yet.

## Files changed

- `client/comparison/react-adapter.js`
- `client/comparison/controller.js`
- `client/multiplayer/proposals.js`
- `client/graphs/shared.js`
- `client/puzzle/renderer.js`
- `multiplayer.js`
- `scripts/frontend-files.cjs`
- `frontend/src/services/legacy-loader.ts`
- `frontend/src/state/session.tsx`
- `frontend/src/components/NativeScreens.tsx`
- `frontend/src/puzzle/GraphCanvas.tsx`
- `frontend/src/puzzle/GraphViewport.tsx`
- `frontend/src/submissions/GraphLens.tsx`
- `frontend/src/submissions/SubmissionGraph.tsx`
- `frontend/src/submissions/SubmissionGallery.tsx`
- `frontend/src/submissions/geometry.ts`
- `frontend/src/submissions/useSubmissionGeometry.ts`
- `frontend/src/submissions/types.ts`
- `frontend/src/submissions/AllSubmissionsView.tsx`
- `frontend/src/submissions/ComparisonWorkspace.tsx`
- `frontend/src/submissions/useGraphViewport.ts`
- `frontend/src/submissions/EventLens.tsx`
- `frontend/src/submissions/SourceLens.tsx`
- `client/session/games.js`
- `docs/FRONTEND_STAGE_6.md`

Build-generated tracked metadata was restored to its exact pre-Stage-6 bytes. Other earlier-stage working
changes remain intact. Temporary tests and diagnostic data are outside the checkout. Test servers are
stopped at completion. No commit or push was made.

Real game-store SHA256 before/after:
`dcdfca2a1c74da659ffd84c1851fe83fc7808f7274c919d3c9eae95df5c9df77`.

Local startup remains `npm run dev` or `PERSISTENCE_DRIVER=json npm start`, one mode at a time.
Stage 6 is the stopping point; Stage 7 requires approval.
