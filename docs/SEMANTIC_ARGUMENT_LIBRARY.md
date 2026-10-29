# Versioned reusable argument library

React game creation explicitly requests `argumentModelVersion: 2`. Existing saved games and older clients that omit the version remain on the occurrence-sensitive version 1 contract. Loading a store never upgrades a game or rewrites its proposals, drafts, scores, nodes, or gold edges. Reimporting an existing version 1 game does not opt it in. There is no upgrade endpoint.

For version 2 imported puzzles, the server creates `puzzleData.semanticArguments`: one item per meaningful value after trimming, collapsing whitespace, and lowercasing for identity. IDs are `arg-v2-` followed by the SHA-256 of that normalized value. Display spelling comes from the first occurrence. Singular/plural, punctuation, and different phrases stay distinct. The catalogue records original event/role occurrence IDs as provenance. Null, blank, `Not specified`, `null`, `None`, `undefined`, `n/a`, and dash/underscore placeholders produce no cards. Synthetic distractors are not generated for version 2. All four original destination roles remain present on each event.

The frontend selects the semantic ID directly; it never resolves a selection using the destination's expected value or gold graph. All library cards remain available. Both placed and connected assignments can reuse the same semantic argument. Removing/replacing a slot affects only that slot. Cards and connector controls omit visible role hints in version 2; accessible control labels retain their purpose. Historical screens and interactions retain their original behavior.

Drafts use snapshot version 3 for version 2 games and preserve the existing per-user/per-game autosave/recovery guards. Each connection has the deterministic ID `JSON.stringify([slotId, semanticArgumentId])`, independent of proposal IDs and other uses of the same argument. Version 2 submission metadata retains these IDs and comparison edges expose them for later evidence work. No evidence selection or Source Lens changes are included.

The backend checks known events, known semantic IDs, unique occupied slots, placed destination events, and exact correspondence between proposal changes and the validated snapshot. It constructs submitted display metadata from server data rather than trusting client-supplied labels/counts. Incomplete private drafts remain saveable.

Gold records and occurrence nodes remain stored with their original IDs. A version-gated scoring adapter maps gold targets to semantic IDs in memory for version 2 proposals/shared graphs. Destination action and role/relation still participate in exact scoring. Distinct wrong values remain wrong; identical values from different occurrences are interchangeable. The existing precision/recall/F1 scorer is unchanged. Unversioned proposals and version 1 games continue to use occurrence-sensitive scoring. Existing stored scores are never recomputed automatically.

Shared-board rendering accepts the same semantic catalogue so submitted identities remain usable downstream. Shared edge replacement is keyed by destination relationship for version 2, allowing the same semantic value in multiple roles. Version 1 behavior remains unchanged. Persistence continues through the existing JSON/LegacyStore repositories; no Prisma schema or dependency change is required.

Local regression checks are in ignored `test/semantic-arguments/`; they are not included in source control. Browser verification uses isolated stores and ports 5273/8100. During verification, a temporary file-backed store encountered macOS `ENOSPC`; browser checks were continued with a memory repository. Existing repository tests separately exercise atomic JSON persistence. No real game store was modified.

## Verification

- `npm test`: 26 passed, 0 failed, 0 skipped (21 engine, 4 backend, 1 frontend).
- Existing migration transformation/feedback Vitest suites: 48 passed, 0 failed, 0 skipped.
- Local semantic model/domain checks: 18 passed, 0 failed, 0 skipped, including occurrence-sensitive historical scoring, catalogue stability, invalid payload rejection, comparison IDs, shared reuse/replacement, and later-phase scoring.
- Targeted Chromium scenarios through React Create Game/ZIP: development 13 checks passed and production 13 checks passed, with no uncaught browser exceptions.
- Production build including Prisma generation and frontend/backend TypeScript compilation passed. Vite retains its bundle-size advisory.
- The existing `baseline-session` browser script failed once in each mode after its first 10 lifecycle checkpoints passed. Its later `placeAgent()` fixture looks for an occurrence-ID library card (`event-1:agent`) in a newly created version 2 game. Those cards intentionally no longer exist. Existing tests were not edited; the fixture needs a future version-aware selector update. The new targeted scenarios select semantic IDs and cover actual drag, click, keyboard, autosave, refresh, scoring, comparison, and private isolation.
- An early file-backed browser run failed on `ENOSPC`; final browser runs used isolated memory repositories. No dependency cleanup or local-file deletion was performed. JSON repository regression tests passed separately.
- Real store SHA256 before/after verification: `2ed0de38c90df7644b2b8b0b30c0de6aaa9abe709bf52d072ef9e68e4c6645b4`.
