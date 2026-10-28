# Stage 8 — Discussion, Chat, and Corrections

## Pre-implementation audit

Read `client/multiplayer/{chat,discussion,corrections-results}.js`,
`client/graphs/shared.js`, `client/workspace/navigation.js`, `multiplayer.js`,
`templates/multiplayer-workspace.html`, `backend/src/routes/api.ts`, the engine
functions `addChatMessage`, `deleteChatMessage`, `updateDiscussionFocus`,
`submitCorrection`, `approveCorrection`, and `applyCorrection`, and the existing
React session, request, Socket.IO and compatibility boundaries.
The three legacy feature modules are byte-identical to the original checkout on
`refactor/modular-structure` (`94dd468a697310409ad7f6375488701f85b80973`).

### Contracts and phase transitions

- UI chat phases: collaborative construction, scoring/discussion, corrections,
  final results. Backend additionally accepts setup chat, but legacy UI does not
  expose it. Initial Proposals forbids chat server-side. Do not broaden UI phases.
- `POST chat {message}` trims text, rejects empty or >1000 chars, records server
  ID, sender ID, phase and createdAt; response includes `{chat, game}`. Render
  server array order and phase dividers. No optimistic append, client record,
  socket-based append, or chronological re-sort. Teacher-only DELETE chat by ID.
  Original metadata displays sender and teacher badge; timestamp exists in API.
- Chat log follows bottom only when within 40px; otherwise preserve reading
  position. Collapse uses body dock classes, chat body visibility, accessible
  toggle attributes and original fixed-panel styling. Preserve these.
- `POST discussion {focusEventId, leaderUserId?}` only scoring/discussion. Teacher
  or current leader changes focus; only owning teacher assigns/unassigns leader.
  Leader must be a game student. Server selects valid issue IDs and reassigns
  leader on focus change using existing ownership algorithm.
- Legacy discussion groups server analyses/missing edges by node ID prefix before
  ':', counts all issues, shows first five per event, sorts count then label,
  retains stored focus or falls back to first group. Teacher sees leader select;
  other students can inspect current item but cannot change focus unless leader.
- Corrections only during Corrections. Active student submits
  `{choiceId, optionId, hintUsed}`. Server rejects closed choice or another pending
  proposal for it. It derives affected owners, automatically counts submitter if
  required, applies when approvals are complete and advances turn then, not when
  a pending proposal is merely created.
- `POST corrections/:id/approve {}` only student owners; role, membership, phase,
  required approvals checked server-side. Repeat approval is idempotent under
  current rules. Teachers do not approve. There is no rejection/cancel endpoint.
  Wrong choices can still be approved/applied with the server's zero score.
- Hint expansion itself is free; the checkbox sends hintUsed. Penalties, score,
  resolved status, approval counts and graph changes come only from server data.
  No frontend calculation or change to phase-transition requirements.
- Chat/discussion/corrections do NOT increment constructionRevision. GET ETags contain game ID plus the global store metadata revision;
  game:changed also reports that store revision, while graph recovery uses the
  construction revision. GameView/write snapshots carry no comparable global
  version or message idempotency key. Mutation responses cannot be
  ordered using constructionRevision. Ignore write snapshots and re-read using
  the existing actor-specific refresh path, with a local causal fence for GETs
  that began before a local write. Never auto-retry a message mutation.
- Existing React session owns the only socket: invalidation -> actor-specific
  REST refresh, reconnect -> room rejoin/recover, ETag polling fallback. Keep it.

### DOM boundary

Chat: #mpChatPanel/Body/Log/Form/SendButton/ToggleButton; replace whole panel with
native JSX and retire references. Corrections: #mpCorrectionsPanel/HintToggle/
CorrectionList; retire whole panel, use a native panel whose visibility React
owns. Discussion priorities: #mpIssueList is shared with unmigrated flat scoring
feedback; add a native discussion slot beside it, hide only the old issue list
in scoring/discussion, and retain flat feedback for later phases. Leave score
summary, Results, final feedback, LegacyGameHost and later-phase graph renderers.

Implementation and verification will be appended after validation.

## Implementation

Native React components:

- `DiscussionPanel`, `DiscussionControls`: grouped authoritative issue data,
  stored focus, teacher leader selection, current-leader focus actions, empty,
  pending and error states. Grouping/labels match the original presentation
  functions; this does not calculate scores.
- `ChatPanel`, `ChatMessage`, `ChatComposer`: existing floating panel/dock styling,
  collapse, phase dividers, server ordering, sender/teacher attribution,
  createdAt metadata displayed as local time, moderation, controlled composer,
  empty history, pending and error feedback. Text is rendered safely by JSX.
- `CorrectionsPanel`, `CorrectionCard`, `CorrectionActions`: existing prompts and
  options, native hint details and checkbox, turn-controlled submissions,
  required-owner approvals, server status/counts/penalty/score. Hint details stay
  open across refresh. No rejection action or penalty calculation was invented.

Hooks and models:

- `useChatDraft` stores only composer text under user/game identity in
  sessionStorage, with an in-memory fallback. Writes are immediate; incoming
  game views never write the draft. Clear only an acknowledged submitted value
  that still matches the current text. Editing during a held send preserves the
  newer draft. Keyed components isolate user/token/game lifecycles.
- `usePhaseMutation` serializes each interface's actions, ignores mutation game
  snapshots, fences pre-write reads, refreshes through the existing session
  command on success/error, and prevents old unmounted identities from updating
  their UI. No automatic mutation retries. HTTP success followed by refresh
  failure remains an acknowledged write with explicit recovery feedback.
- Typed pure discussion helpers preserve issue grouping, first-five summaries,
  full counts, labels, default presentation and phase visibility.

### Shared synchronization boundary

React still owns one session and one Socket.IO connection; the existing
invalidation/rejoin/recover/ETag fallback architecture is unchanged. Messages and
corrections are rendered from the session's actor-specific server view using
server IDs. Notifications do not append a second copy of a record.

Construction revisions cannot order chat/discussion/correction snapshots.
`SessionStore` now exposes a local game read epoch. `loadGame` ignores a read
that started before a local mutation fence, in addition to its existing
identity, request-controller, route and construction-revision guards.

This also required closing two cross-feature acknowledgement paths:

1. `client/core/api.js` keeps the current game projection when a same-game
   legacy write completes and triggers the existing actor-specific refresh.
   A delayed score acknowledgement cannot restore an earlier phase or erase
   newer chat/corrections. Its command still receives acknowledgement; server
   rules and endpoints are unchanged. There is no optimistic state merge.
2. `useConstruction` preserves its original request-ID/revision/serialization
   contract but reconciles its accepted acknowledgement through a fresh game
   read. A delayed construction response cannot erase newer chat arrays.
   Provisional graph acknowledgement remains revision guarded; graph geometry,
   move semantics, viewport and backend behavior are unchanged.

These changes are necessary integration for native phase interfaces, not a
migration of scoring or other gameplay. Held-response browser scenarios cover
both paths and delayed native approval responses.

### Ownership and permissions

| Phase/workflow | Teacher | Students |
| --- | --- | --- |
| Reading / Initial Proposals | Native chat hidden | Native chat hidden; server also forbids Initial chat |
| Collaborative Construction | Chat and moderation | Chat; existing server-controlled construction turns |
| Scoring and Discussion | Focus changes and leader assignment/unassignment | Current leader changes focus; others inspect current issue |
| Corrections: choices | Read-only choices and hints | Current student submits; other students inspect |
| Corrections: approvals | No approval control; server rejects teacher approval | Required, unapproved owners approve regardless of whose turn it is |
| Final Results | Chat and moderation; Results remain legacy | Chat; Results remain legacy |

All UI gates mirror existing capabilities. API authorization remains decisive;
403/409 cases are tested. No phase transition, leader selection algorithm,
correction action, score or penalty rule was changed.

### DOM boundary

The compatibility loader retires old chat/correction panels and creates React
portal slots. Detached references remain available to legacy initialization;
legacy render/bind entry points return in native mode. The native correction
panel uses its own ID and derives visibility from React phase/tab state, so the
old workspace controller does not edit that native interface.

The native discussion slot sits beside the original issue list. Only that old
list is hidden during Scoring and Discussion. Legacy score summary, flat issues
in later phases, final Results and feedback keep their original renderer. Shared
later-phase graph focus still consumes the existing server view and legacy data
helpers. `LegacyGameHost` remains in place. No new native component injects HTML
or invokes a legacy DOM-building function.

## Files changed

16 implementation files plus this report:

| File | Purpose |
| --- | --- |
| `frontend/src/discussion/ChatPanel.tsx` | ChatPanel, ChatMessage, ChatComposer; native history/composer/moderation/dock |
| `frontend/src/discussion/DiscussionPanel.tsx` | DiscussionPanel and DiscussionControls |
| `frontend/src/discussion/CorrectionsPanel.tsx` | CorrectionsPanel, CorrectionCard, CorrectionActions |
| `frontend/src/discussion/usePhaseMutation.ts` | Safe pending writes, acknowledgement/read separation, recovery |
| `frontend/src/discussion/useChatDraft.ts` | User/game-scoped unsent text preservation |
| `frontend/src/discussion/model.ts` | Typed pure phase/label/issue presentation helpers |
| `frontend/src/discussion/types.ts` | Existing server feature contracts |
| `frontend/src/components/NativeScreens.tsx` | Stable keyed feature portal composition |
| `frontend/src/services/legacy-loader.ts` | Retired panels, new slots, runtime asset version |
| `frontend/src/state/session.tsx` | Native ownership and local read epoch |
| `client/session/games.js` | Fence stale pre-write game reads |
| `client/core/api.js` | Prevent legacy write acknowledgements rolling back the authoritative projection |
| `frontend/src/collaboration/useConstruction.ts` | Preserve native phase arrays across delayed construction acknowledgements |
| `client/multiplayer/chat.js` | Native ownership render/bind guards |
| `client/multiplayer/discussion.js` | Native priorities render guard; graph data helpers retained |
| `client/multiplayer/corrections-results.js` | Correction render guard and separation of native discussion from legacy flat feedback |

No dependency, stylesheet, backend, API contract, Prisma schema, persistence,
checked-in test, or stored-game changes were made in this stage.

## Verification results

Actual macOS ARM64; Node **v22.23.4**, generated Prisma Client **6.19.3**.
Actual checkout: `/Users/alekhyaayinam/Projects/React_framework_of_edugame`.

- `npm run dev`: shared TypeScript build, Prisma generation and automatic legacy
  asset generation succeeded; Vite **5173** and Express **8000** served correctly.
- `PERSISTENCE_DRIVER=json npm start` with an isolated LOCAL_STORE_PATH:
  full prestart `npm run build` succeeded (legacy/shared/frontend TypeScript and
  Vite/Prisma/backend TypeScript), then Express served the built React app on
  **8000**. PostgreSQL and Docker were not required.
- Existing `npm test`: **26 passed, 0 failed, 0 skipped**: engine 21, backend 4,
  frontend 1. Includes existing server discussion/approval/penalty tests and
  three-player Socket.IO validation/recovery coverage.
- Temporary Stage 8 unit/component tests: **18 passed, 0 failed, 0 skipped**.
  Staging frontend Vitest total is 19 including the existing shell test.
  Coverage: pending serialization, ignored stale acknowledgements, read fencing,
  denied/failed writes and recovery, unmount handling, storage failure fallback,
  phase visibility, issue grouping, authoritative penalty rendering, owner
  permissions, safe text rendering and stable hint details.
- Native browser checks: **213 passed in development (5173), 213 passed in production (8000), 0 failed and 0 skipped in each mode; no uncaught browser exceptions**.

Per-mode scenario breakdown:

| Scenario | Checks |
| --- | ---: |
| New teacher + three-student discussion/chat/corrections workflow | 24 |
| New read/write races, chat history scroll, draft/viewport preservation, non-owner and duplicate proposal denial | 15 |
| Prior native collaborative construction/turn/history/undo/reset | 22 |
| Prior large graph/gesture/revision/reconnect scenarios | 18 |
| Prior authentication/session/socket/expiry | 14 |
| Prior generic collaborative graph and candidate execution | 8 |
| Prior native screens, roster, styling and phase controls | 18 |
| Prior puzzle interactions/proposal parity/shared workflow | 25 |
| Prior private draft/image recovery | 9 |
| Prior private geometry/viewport stability | 22 |
| Prior submitted graphs and comparison lenses | 27 |
| Prior generic submissions and stale route/score responses | 11 |
| Total | 213 |

Browser checks include teacher leader assignment, leader focus changes,
nonleader denial, teacher moderation/student delete denial, server ordering and
IDs, live updates, drafts during navigation and reload, editing while a send is
held, missed-notification recovery with one live socket per identity, failed
send with no retry, reader scroll preservation and near-bottom follow.

Correction checks include turn-only submissions; teacher/wrong-turn/non-owner
403/409 responses; required-owner approvals; duplicate pending proposal rejection;
repeat approval; authoritative standard 3-point penalty/7-point score; a custom
6-point penalty with an incorrect option's server zero score; a held native
approval acknowledgement while a second client submits the next correction;
phase transitions and refresh recovery. No client-side scoring was used.

Held legacy scoring and construction responses cannot roll back a later phase,
newer messages or viewport state. A GET held across a local message write cannot
remove the acknowledged message. Native graph DOM, zoom, scroll and local drafts
remain stable through chat collapse and graph/lens navigation.

Temporary checks live only under `/private/tmp`, including
`stage8-workflows.cjs`, `stage8-races.cjs`, `stage8-prior-*.cjs`, their mode logs,
and `mosaic-stage8/frontend/src/discussion/stage8.local.test.tsx`.
One exploratory run timed out at the private-proposal precondition before the
extended tests; the added diagnostic did not reproduce that timeout, and the
complete actual-checkout suites passed. No unverified root cause is assigned.
Intentional socket disconnects can produce expected Vite proxy reset/broken-pipe
logs; recovery and absence of uncaught browser exceptions were checked separately.

### Legacy baseline comparison

Re-ran the unchanged `test/browser/lenses-lifecycle.spec.js`: **1 passed, 2
failed, 0 skipped**. Exact test identities/statuses match the saved Stage 7
baseline:

- Line 57: standalone sample scoring, discussion/chat, owner approvals, hints and
  completed Results **passed**.
- Line 5: **pre-existing failure** waiting for the old “Initial proposal
  submitted” status; the assignment is already commented out in legacy proposals.
  The test stops before later lens assertions.
- Line 109: annotated **pre-existing hidden shared-graph zero-arrow defect** in
  the retained legacy discussion renderer.

The full 28-test legacy selection was not re-run in Stage 8; its Stage 7 result
was 15 passed/13 failed. Do not treat that historical count as a new full-suite
result. Logs/traces: `/private/tmp/stage8-legacy-discussion.json` and
`/private/tmp/stage8-legacy-browser-results`. Repository tests were not edited.

## Remaining limitations and legacy dependencies

1. There is no rejection/cancel-correction endpoint. A wrong option can be
   applied with server zero points; the UI preserves this rule rather than
   inventing teacher rejection or confirmation semantics.
2. Chat/discussion/submission endpoints have no message request-ID/idempotency
   contract. Local pending locks prevent repeated UI sends, and no mutation is
   automatically retried. A manual retry after an uncertain network result can
   still duplicate a message; the UI retains text and asks the user to check
   history. Socket+REST delivery of one accepted record does not duplicate it.
3. This stage adds local causal read fences, not a new server-side concurrency
   protocol. Existing REST refresh, ETag fallback and reconnection recover server
   truth; existing backend turn/approval rules remain the authority.
4. Scoring, flat score feedback, final Results, later-phase shared graph rendering
   and the teacher solution Study/Review island remain legacy. The legacy graph's
   known first-reveal zero-arrow defect remains outside this UI migration.
5. Session/workspace compatibility projection, legacy graph discussion data
   helpers and LegacyGameHost remain. No second auth, socket or polling manager
   was introduced. Stage 7 request IDs/revisions and Stage 5/6 graph contracts
   remain intact.
6. Automated browsers were Chromium. Physical hardware-specific gestures,
   Safari/Firefox and a classroom LAN were not verified here; these are not
   claimed as covered by the local scenarios.

## Integrity and Stage 9 recommendation

All test server writes used isolated JSON stores under `/private/tmp` with
`PERSISTENCE_DRIVER=json IMPORT_LEGACY_STORE=false LOCAL_STORE_PATH=...`.
Real `data/game_store.json` retained SHA-256
`dcdfca2a1c74da659ffd84c1851fe83fc7808f7274c919d3c9eae95df5c9df77`.
HEAD remains `6c37388cf680879e923e43f11371767d616eb7d4`; no commit or push.
Only the listed 16 implementation files and this report differ from the Stage 8
starting copy. Compiler-generated TypeScript/config metadata was restored to its
exact initial bytes, including the pre-existing user build-info modification.
Temporary tests were not copied into the repository. Test servers are stopped.

Recommended Stage 9: native Scoring, Results and final feedback presentation,
including the remaining phase-specific shared-graph score/focus annotations only
within approved scope. Reuse authoritative server metrics, penalties and approval
results; add parity cases for missing/reversed/mislabeled edges, final
participation, hints, completion/reopening, and the legacy first-reveal geometry
defect. Do not change scoring formulas or remove LegacyGameHost prematurely.

Stage 8 stops here; Stage 9 has not been started.
