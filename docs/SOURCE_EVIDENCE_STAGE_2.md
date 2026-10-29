# Source Evidence Stage 2 — Initial Proposal highlighting and management

## Scope

This stage adds frontend evidence selection and management only for evidence-enabled semantic version 2 games (`evidenceModelVersion === 1`). Existing version 1 and pre-policy version 2 activities retain their earlier UI and submission behavior. The Stage 1 evidence contract, backend validation, privacy fix, semantic identity model, scoring, gold edges, and all comparison lenses remain unchanged.

Stage 2 source files:

- `frontend/src/puzzle/StoryEvidence.tsx` — toolbar, active-target labels, selected-range preview, explicit Add/Cancel, passage review/removal, status/errors and missing-connection list.
- `frontend/src/puzzle/storySelection.ts` — exact paragraph segmentation, DOM Range-to-canonical offsets and native keyboard caret/selection helpers.
- `frontend/src/puzzle/StoryPanel.tsx` — retained paragraphs with canonical separator text nodes, focusable read-only story region, scoped native keyboard handling and toolbar slot.
- `frontend/src/puzzle/PuzzleBoard.tsx` — active target tracking for click/drag/connector assignments and existing targets, toolbar integration, submission gating.
- `frontend/src/puzzle/evidence.ts` — pure readiness check reusing Stage 1 validation.
- `frontend/src/styles/migration.css` — scoped student theme, focus indicators, selection cursor and stable toolbar dimensions.
- This report.

## Connection ownership and editing

Each new assignment becomes the active evidence target using the unchanged `JSON.stringify([slotId, semanticArgumentId])` identity. Existing connections can be selected through their occupied graph targets or the accessible connection selector; graph pointer/key capture also recognizes target/edge controls without replacing their existing interaction handlers. Argument values reused in other events have separate collections. The active ID is UI state only; the existing puzzle snapshot remains the sole owner of graph/evidence data.

Add Evidence is separate from Submit Initial Proposal. It calls `setConnectionEvidence()` through `usePuzzleDraft.change()`, triggering existing autosave, refresh recovery and dirty-state protection. Cancel discards only the pending selection. Removal compares source/revision/span identity, not merely a possibly stale list index, and preserves the exact remaining quotations. Connection deletion/replacement continues to use Stage 1 pruning. Adding cannot silently rewrite stale stored excerpts. Duplicate passages produce an actionable error, which repeated identical `selectionchange` events do not erase.

## Exact selection mapping

The existing paragraph renderer split text on blank lines and discarded those separators. Evidence-enabled rendering keeps precisely the same paragraph strings and elements while retaining the original separator strings as actual whitespace text nodes between them. Browser verification confirms unchanged story-panel height. The canonical story is not searched, trimmed, normalized, or rewritten by selection handling.

Both Range endpoints must be inside the Story Source content. The root's complete `textContent` must equal the canonical source. A prefix DOM Range from the root start to each endpoint gives the exact UTF-16 offsets through its string length. The selected Range string must equal `source.text.slice(start, end)`. Backward selections use the Range's ordered boundaries. This preserves CRLF, blank lines, emoji, Unicode and repeated occurrences. Outside-story, empty, whitespace-only and canonical-mismatch selections are rejected; Stage 1 validation also enforces bounds, limits, duplicates and surrogate safety.

Add's pointer/key handlers retain the last verified range for its current target before focus can collapse it. Mouse-down preserves native selection. Switching targets, source revisions, or leaving the editable workspace clears pending selection. The scoped document selection listener is removed when inactive/unmounted. Saved excerpts live in the draft, not in a second selection store.

The story is focusable and read-only. Arrow/Shift+Arrow uses the browser's native `Selection.modify` API for caret movement/selection; word/line modifiers and Home/End are supported. Ctrl/Cmd+A in the focused region selects only the story. No contentEditable surface or custom text editor is introduced. When `Selection.modify` is unavailable, normal browser behavior remains available. Toolbar controls support keyboard focus and activation, visible outlines, status text and explicit missing-evidence labels rather than color alone.

## Layout and submission

The toolbar has a stable, scrollable height (16rem desktop; 19rem narrow layouts), so active target changes, pending previews, and passage lists do not push the graph. No scrollIntoView, focus transfer, graph refit, zoom-baseline change, geometry change, or viewport reset is performed when creating/selecting connections. Automated checks compare page scroll, board scroll, fit and zoom across connection creation.

The toolbar displays the number of completed connections with valid evidence and lists each missing/invalid connection. Submit is disabled for evidence-required games until the graph has a completed connection and every connection has at least one valid passage; all stored passages must satisfy the existing backend contract. Missing source text remains an actionable configuration error. Backend submission validation is still authoritative. Historical submission enablement is unchanged.

## Verification

Final results (zero failures/skips):

| Check | Passed |
| --- | ---: |
| Standard engine/backend/frontend (`npm test`) | 26 |
| Existing migration transformation/feedback suites | 48 |
| Selection and management tests | 15 |
| Existing draft/autosave/race tests | 5 |
| Existing Stage 1 evidence validation checks | 27 |
| Existing semantic compatibility checks | 18 |
| Chromium development browser checks | 22 |
| Chromium production browser checks | 22 |
| Three-student REST/Socket.IO/JSON privacy checks — development | 16 |
| Three-student REST/Socket.IO/JSON privacy checks — compiled production | 16 |

Browser checks cover native mouse highlighting, keyboard-only selection initiation and Add activation, visible focus/student colors, repeated Unicode text, backward ranges, paragraph boundaries, multiple passages, duplicate rejection, cancel/outside rejection, independent reused-argument collections, selecting/replacing/deleting connections, autosave, refresh/reconnect, missing-evidence gating, successful submission and unchanged scoring, privacy, narrow layouts and historical version 1 behavior. Source-panel text and paragraph strings are exact and its height matches the previous rendering.

Production build, Prisma generation, TypeScript and whitespace checks pass. Vite retains its existing bundle-size advisory. Test servers use isolated ports/stores; no real game data is modified. Real store SHA256 before/after this stage: `c6b86a9ee148c2a6aa287c82e22ac44ec4cc219de01c5c224dcea6c2d2d684a1`.

Temporary tests remain ignored in `test/source-evidence-ui/` and the existing ignored test directories. No dependencies installed; no commit or push. Earlier pending work is retained.

## Remaining before Stage 3

Stage 3 should consume each proposal's submitted per-connection evidence in Source Lens with player attribution and clear handling of historical submissions without evidence. It must distinguish chosen passages from existing heuristic source matches. No Source Lens change is included here.

Browser automation covered Chromium. Physical trackpad/touch selection, Safari/WebKit/Firefox selection details, and screen-reader behavior still warrant manual verification. Existing fitted graph controls can overlap (a disconnect control may cover a connector label); selection through occupied targets and the connection selector is verified, and graph geometry was deliberately preserved.
