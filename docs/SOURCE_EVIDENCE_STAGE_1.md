# Source evidence — Stage 1: contracts, private persistence, validation

No evidence-selection UI, Add Evidence button, or Source Lens UI is implemented in this stage. Semantic argument identities, scoring, Graph Lens, Event Lens, layout and styles remain unchanged.

## Policy and compatibility

New React-created semantic games receive `evidenceModelVersion: 1` at creation and import. The policy belongs to the server's game/puzzle data; client metadata cannot disable it. Existing version 1 games and existing version 2 games without that policy are never upgraded on load. Their old evidence-free drafts and proposals remain valid, and existing submissions are not revalidated or rescored. Optional evidence may be stored for pre-policy version 2 games and is validated if supplied.

For policy-enabled games, the backend requires evidence on submission now. Because the UI is intentionally deferred, users cannot yet complete these new submissions through the UI alone. The current UI displays the backend validation error. Stage 2 must supply highlighting and the explicit Add Evidence action before this feature is classroom-ready. Existing activities remain on their old policy.

## Canonical source and offsets

`GameView.puzzleData.evidenceSource` is derived on read, not migrated into existing stores:

```ts
{
  id: `story:${gameId}`,
  revision: sha256(exactCanonicalText),
  offsetUnit: "utf-16",
  text: string,
  available: boolean
}
```

Canonical text is exactly the private `StoryPanel` source: `puzzleData.story`, or joined nonempty event descriptions separated by two newlines. No extra Unicode/newline/whitespace normalization occurs. The importer already trims its story on import. Offsets are zero-based UTF-16 code units, start inclusive/end exclusive; they are not UTF-8 byte positions or rendered DOM positions. Surrogate-pair splits are rejected. Repeated identical passages remain distinguishable by their offsets. A game without non-whitespace canonical text can save drafts, but strict submission returns 409 with a clear missing-source error. There is no silent evidence waiver or reimport.

## Private snapshot contract

```ts
{
  version: 3, // existing semantic snapshot version
  placedEvents, slots, loosePieces,
  evidence: {
    version: 1,
    connections: {
      [JSON.stringify([destinationSlotId, selectedSemanticArgumentId])]: [
        { sourceId, sourceRevision, start, end, text }
      ]
    }
  }
}
```

Multiple excerpts and multiple independent uses of an argument are supported. The server derives `text` from the canonical source. Request text may be omitted; if supplied, it must match the derived quotation exactly. Unknown fields are not persisted as evidence. Each connection allows up to 20 passages of at most 10,000 UTF-16 units each. Empty/whitespace excerpts, duplicate spans, invalid/noninteger/out-of-range offsets, unknown source IDs, stale revisions, unsupported evidence versions and orphan connection keys are rejected. Distinct overlapping spans are allowed.

`setConnectionEvidence()` is the pure future Add Evidence action; it derives quotations and updates the existing snapshot. `retainConnectionEvidence()` prunes keys after deletion/replacement. `usePuzzleDraft.change()` invokes pruning for all graph edit paths, and draft signatures include evidence so evidence-only changes autosave. Normalization, session cache recovery, dirty-state guards, in-flight-save handling and interaction locks preserve evidence along with graph assignments. Layout/zoom edits do not change connection keys. Selecting the same argument again preserves evidence; selecting a different one removes the old connection's evidence.

Backend normalizers preserve evidence only when explicitly handling private progress/submission. Shared-progress normalization intentionally discards it. Executing a proposal does not transfer private evidence into shared progress. Submitted evidence stays in the immutable submitted proposal snapshot, visible through existing authorized proposal projections after Initial Proposal; Source Lens does not consume it yet.

## Atomic submission

`SessionStore.submitPuzzle()` flushes the draft first, then builds graph changes from that exact flushed snapshot using the puzzle adapter's snapshot argument. The backend validates semantic assignments, derives completed connections from those assignments, verifies graph changes match the snapshot, validates every supplied excerpt, and enforces at least one valid passage for every completed connection when policy is enabled. Client counts, metadata policy overrides and a separate evidence map cannot bypass validation. Incorrect argument selections may have valid evidence and remain incorrect when scored. Incomplete drafts, including empty passage lists, remain saveable.

## Socket privacy

The prior `graph:update` handler broadcast the updating student's actor-specific `GameView` as `graph:state.game`; it included private `puzzleProgress` even though React ignored it. The event name/envelope, accepted move payload, revision checks, turn logic, acknowledgements and recovery remain intact. Room-wide `game` now contains an explicit public shared-state projection only:

- `id`, `phase`, `constructionRevision`, `sharedEdges`
- evidence-free `collaborativePuzzleProgress`, `currentTurnUserId`

It contains no private progress, per-user drafts, proposals, unpublished evidence or teacher-only fields. React continues its existing actor-specific REST refresh. Acknowledgements and `graph:recover` remain private to the caller. Socket join/recover/update also revalidate the current token, so a revoked/expired token cannot recover private data using cached handshake authentication. REST endpoints retain their existing private/no-store caching and actor projection.

## Persistence

No Prisma schema, scoring, source import contract or dependency changes. Evidence is additive JSON in existing private progress and proposal metadata, persisted by the JSON and LegacyStore repositories. Existing store loading does not add a policy, rescore proposals, reimport or reset games.

## Stage 2 decisions and integration

1. Map DOM selections in the existing Story Source panel to canonical UTF-16 offsets, including paragraph breaks, CRLF, quotes and emoji. Do not calculate offsets from visually collapsed whitespace.
2. Implement highlight selection plus a separate explicit Add Evidence action through `setConnectionEvidence()` and the existing draft save flow. Do not create a second graph/evidence store.
3. Decide how to present/reorder/remove passages and select the active connection, and how to explain a changed source revision. Invalid excerpts must remain actionable errors.
4. Surface no-usable-story configuration errors before students attempt submission. Enabling policy for historical activities requires a separate explicit design; no migration tool exists.
5. Keep actual player-selected evidence distinct from Source Lens's existing heuristic excerpts when the later Source Lens stage is approved.

## Verification results

All final suites below passed with zero failures and zero skipped checks:

| Suite | Passed |
| --- | ---: |
| Existing standard engine/backend/frontend tests (`npm test`) | 26 |
| Existing migration transformation/feedback tests | 48 |
| Prior semantic model checks using a pre-evidence-policy v2 fixture | 18 |
| Evidence domain/validation checks | 27 |
| React draft autosave/recovery/race tests | 5 |
| Three-student REST/Socket.IO and JSON persistence — development | 16 |
| Three-student REST/Socket.IO and JSON persistence — compiled production | 16 |
| Targeted Chromium regression — Vite development | 16 |
| Targeted Chromium regression — built frontend/compiled backend | 16 |

Backend checks cover multiple excerpts, missing evidence, source/quote forgery, revision mismatch, invalid offsets, surrogate splits, duplicate spans, orphan keys, policy downgrade compatibility, unchanged scoring, and missing story. Hook tests cover evidence-only autosave, cached recovery, disconnect pruning, incoming refresh races, and older in-flight saves. Network checks cover Maya/Liam/Noah isolation, caller-only recovery and acknowledgement, public room payloads, reconnect, token revocation, and isolated JSON-file persistence. Browser tests retain semantic reuse/click/drag/keyboard/scoring/comparison checks and seed evidence through APIs because no evidence UI exists yet. They verify the existing error feedback for missing evidence and then successful submission after private API evidence save, refresh and reconnect.

Production build, Prisma generation and TypeScript compilation passed. Vite retains its existing large-chunk advisory. Browser coverage was Chromium; PostgreSQL was not started. JSON persistence was tested on isolated stores, and the PostgreSQL LegacyStore path uses the same additive JSON representation without a schema change. No real store was opened by test servers.

Temporary tests are ignored under `test/source-evidence/` (plus the existing ignored semantic fixtures); they are not committed. Real store SHA256 remained `c6b86a9ee148c2a6aa287c82e22ac44ec4cc219de01c5c224dcea6c2d2d684a1` throughout this stage. Earlier semantic-library changes and the pre-existing lockfile modification were preserved. No commit or push was performed.
