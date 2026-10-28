# Stage 5: native private graph geometry and viewport

Scope: private student puzzle and the existing native teacher solution board only.
Backend, progress/proposal formats, scoring, CSS, authentication, and Socket.IO contracts are unchanged.

## Review and baseline

Compared the current Stage 4 implementation with `refactor/modular-structure`, commit
`94dd468a697310409ad7f6375488701f85b80973`, in the original UI_educational_game checkout.
The pure rectangle anchors, six shared-card anchors (radial fallback above six), role-specific
cubic curves, 8-unit endpoint gaps, and cubic midpoint labels are carried over without a formula change.
Initial-grid agent edges run argument-to-action; other private edges run action-to-argument.
Connected bank cards use the existing per-slot anchor order; transient connectors use client coordinates.

Graph entry points and remaining consumers:

| Entry | Owner after Stage 5 |
| --- | --- |
| `frontend/src/puzzle/PuzzleBoard.tsx` | Native private JSX; `GraphCanvas`, `GraphEdge`, `GraphNode`, `GraphViewport`, `ZoomControls` |
| `client/puzzle/renderer.js`: `updateArgumentGraphEdges`, `updateStoryArgumentGraphEdges`, `renderReview` | Legacy collaborative board and teacher review island |
| `client/graphs/submission.js`: `createSubmittedPuzzleGraph`, `createProposalGraphPreview` | Submitted graphs / teacher All Submissions |
| `client/comparison/controller.js` and `graph-event.js`, `source.js`, `submissions.js` | Legacy comparison lens controllers and rendering |
| `client/puzzle/react-adapter.js`: `describe`, `review` | Shared reference data ordering/distractors and explicit teacher review island |
| `client/puzzle/react-adapter.js`: `measure`, `viewport` | Retained compatibility/reference helpers; native private code no longer calls them |
| `app.js`, `client/puzzle/multiplayer-bridge.js` | Existing gameplay bridge delegates private snapshots/zoom to React, collaborative paths remain legacy |

No shared legacy graph module was removed or changed in Stage 5. Stage 4's existing renderer
exclusion prevents legacy global edge updates from touching native private graph elements.

## Geometry and render ownership

`geometry.ts` contains typed, pure point/rectangle transforms, anchors, cubic paths, and midpoint calculations.
`measureGraph.ts` reads native layout rectangles once per element in one read phase, then computes geometry
without DOM writes. Hidden graphs retain their last valid geometry. Connected palette cards are measured
relative to the transformed board, including during viewport scrolling.

React renders the SVG paths/marker, node elements, labels, dimensions, transform variable, zoom controls,
and stage size. Geometry is derived presentation data, never a second editable graph model. Stage 4's
`usePuzzleDraft` remains the sole progress owner; proposal generation and persistence are unchanged.

## Zoom, pan and stability contract

`viewport.ts` carries the original fit-to-max interpolation, inverse, and pointer focal transformations.
`usePuzzleViewport` owns each private viewport instance, observers, animation frames, and cleanup.

- 0% is fitted view; 100% is 1.5 magnification; Reset selects 0%.
- Initial grid fit uses viewport minus 48px padding against grid width and one 706px event-row region,
  independent of event count; the full fixed grid remains scrollable. This is the original behavior.
- Teacher solution fits its content bounds; empty-canvas fallback retains the 2800-unit canvas and .1 floor.
- The fit baseline is established once and retained on resize, placements, and server refreshes.
- Ctrl/Cmd-wheel (including Chromium's trackpad pinch wheel path) uses the original exponential factor
  `.0015`, line multiplier 30, page multiplier viewport height, coalesced per animation frame.
- Plain wheel scrolls horizontally/vertically without zooming. Pointer panning uses the existing target exclusions.
- Pointer capture, Escape, blur, pointercancel and lost capture terminate their owning gesture.
- Card/connector and pan ownership are mutually exclusive; zoom is ignored during either gesture.
- Dimensions are frozen during gestures; pending layout runs after release. Server draft adoption is deferred
  during pan as well as card/connector gestures. Resize observation and measurements are coalesced.
- Scroll changes remeasure connected-card edges; geometry updates preserve keyed elements rather than rebuilding DOM.
- Private viewport metadata (fit, percentage, dimensions, scroll) is best-effort cached in sessionStorage,
  scoped to user/game/solution and puzzle identity. It survives hide/show, navigation and refresh.
  This cache has no game data or authority over drafts. Other legacy viewports keep their existing independent state.

## Verification

Verified on macOS ARM64 / Node v22.23.4:

| Check | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Existing `npm test` (engine 21, backend 4, frontend 1) | 26 | 0 | 0 |
| Temporary frontend suite (existing 1 + Stage 4 draft 17 + Stage 5 geometry/viewport 24) | 42 | 0 | 0 |
| Targeted native browser scenarios, development | 88 | 0 | 0 |
| Targeted native browser scenarios, production | 88 | 0 | 0 |
| Selected existing legacy browser suite | 10 | 2 | 0 |

The frontend unit rows overlap by the one existing test; do not sum them as independent tests.
Native browser checks comprise screen/session/socket scenarios (32), board/workflow compatibility (25),
recovery/images/save serialization (9), and focused geometry/viewport scenarios (22).
The final cache-read/disposal cleanup was rechecked with all 42 temporary unit tests and all 22 focused
browser scenarios in both modes; the larger compatibility group passed before that cleanup.

Both `npm run dev` (5173) and `PERSISTENCE_DRIVER=json npm start` (8000) passed on the actual checkout.
The latter ran the complete shared/frontend/backend build and Prisma generation successfully.
Physical touchpad input was not tested; wheel-based pinch events were synthesized.

Two selected legacy failures match the saved Stage 4 and earlier baseline reports (each 10/2/0):

1. `test/browser/fit-relative-zoom.spec.js:42`, Graph/Event lens fit baseline: fixture `placeAgent` cannot
   find its first event cluster, before any lens assertion. A fixture/phase readiness issue remains the
   likely cause; no claim is made that its lens assertions passed.
2. `test/browser/puzzle-construction.spec.js:5`, import/private submission: line 39 expects
   `#mpStatus` to contain "Initial proposal submitted", while the corresponding `setStatus` call in
   `client/multiplayer/proposals.js` is commented out. The prior trace records a successful proposal POST.

These fixtures exercise the standalone legacy server, whereas the native scenarios exercise Express +
React in dev/production. They are different suites. Stage 5 changes no legacy client source, and its two
legacy failures match both saved baselines. No new application regression was observed in tested paths.

An initial temporary graph script used the teacher's button label for student navigation and kept a
helper across reload; those harness errors were corrected. One reused-store phase setup failed and
passed on a fresh isolated store. No application code was changed to hide those setup failures.

All browser scenarios use isolated
JSON stores under `/private/tmp`; the real `data/game_store.json` is never used for test writes.
Temporary browser/unit/parity tests remain outside the checkout. Existing checked-in tests are unchanged.

Hardware limits: headless Chromium can synthesize Ctrl/Cmd wheel/pinch events, but cannot establish physical
Apple touchpad feel, Safari-specific gestures, or device-level browser cancellation behavior. Manually
check those on the classroom target hardware before relying on them.

## Removal / next stage

Private graphs no longer depend on the reference viewport or measurement implementation. Keep legacy
renderers until their collaborative, submitted, comparison, and teacher-review consumers have native
replacements with parity coverage. A subsequent approved stage can migrate comparison/submitted graph
views using these pure geometry and viewport primitives, retaining independent view state and existing
proposal semantics. Do not remove `describe` until ordering/distractor helpers are migrated with parity tests.

## Changed files and integrity

Stage 5 changes exactly these 12 source/documentation files:

- `frontend/src/puzzle/GraphCanvas.tsx` (GraphCanvas and GraphEdge)
- `frontend/src/puzzle/GraphNode.tsx`
- `frontend/src/puzzle/GraphViewport.tsx` (GraphViewport and ZoomControls)
- `frontend/src/puzzle/geometry.ts`
- `frontend/src/puzzle/viewport.ts`
- `frontend/src/puzzle/measureGraph.ts`
- `frontend/src/puzzle/usePuzzleViewport.ts`
- `frontend/src/puzzle/usePuzzlePointer.ts`
- `frontend/src/puzzle/PuzzleBoard.tsx`
- `frontend/src/puzzle/EventCluster.tsx`
- `frontend/src/puzzle/types.ts`
- `docs/FRONTEND_STAGE_5.md`

Other working-tree changes belong to earlier stages and were preserved. Build-generated tracked metadata
was restored from its exact pre-Stage-5 bytes. No commit or push was made. The real game store SHA256
remains `dcdfca2a1c74da659ffd84c1851fe83fc7808f7274c919d3c9eae95df5c9df77`.

Test servers are stopped after verification. Normal local startup remains `npm run dev` or
`PERSISTENCE_DRIVER=json npm start` (run one mode at a time). No PostgreSQL/Docker is required.
