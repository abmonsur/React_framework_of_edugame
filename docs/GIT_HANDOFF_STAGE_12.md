# Stage 12 Git handoff inventory

Actual repository: `/Users/alekhyaayinam/Projects/React_framework_of_edugame`. Branch **main**; HEAD **6c37388cf680879e923e43f11371767d616eb7d4**. No stage, commit, push, rebase, reset, stash or discard was performed. This is an inventory and a proposed future review strategy, not an executed Git plan.

## Starting state and provenance

Fresh Stage 12 baseline had **122 pending paths: 34 modified, 2 deleted, 86 untracked**, and a manifest of 276 existing tracked/nonignored untracked files. Full baseline status: `/private/tmp/stage12-baseline-status.txt`; SHA256 manifest: `/private/tmp/stage12-baseline.json`; ignored inventory: `/private/tmp/stage12-ignored.txt`; exact generated metadata backups: `/private/tmp/stage12-metadata/`. These paths are local ephemeral evidence; preserve them outside source control before cleaning temporary files.

All pending changes below were already present from earlier migration stages except the explicitly identified Stage 12 source/docs overlays. Stages 2–11 remain uncommitted. Do not claim this inventory proves authorship of every pre-existing diff. No newly discovered unrelated source change was silently reverted.

## Complete pending source/documentation inventory

` M` = tracked working-tree modification, ` D` = tracked deletion, `??` = nonignored untracked. Inclusion means proposed review only. Actual final status should be rechecked immediately before any later authorized commit. Starting generated changes are preserved, not automatically included.

| Status | Exact path | Future disposition | Provenance / purpose |
| --- | --- | --- | --- |
| ` M` | `.gitignore` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `.nvmrc` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `README.md` | INCLUDE after review | Stage 12 current architecture/setup/test/security/manual/readiness/handoff documentation |
| ` M` | `app.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `backend/package.json` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/comparison/controller.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `client/comparison/react-adapter.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/core/api.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/core/dom.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/graphs/shared.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/graphs/zoom.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/multiplayer/chat.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/multiplayer/corrections-results.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/multiplayer/discussion.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/multiplayer/move-history.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/multiplayer/proposals.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12; focused Stage 12 keyboard/status change layered on top |
| ` M` | `client/puzzle/interactions.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/puzzle/multiplayer-bridge.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/puzzle/progress.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `client/puzzle/react-adapter.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/puzzle/renderer.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/session/authentication.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/session/games.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/session/players.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/workspace/feedback.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `client/workspace/navigation.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `client/workspace/react-boundary.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `docs/ARCHITECTURE.md` | INCLUDE after review | Stage 12 current architecture/setup/test/security/manual/readiness/handoff documentation |
| `??` | `docs/FRONTEND_STAGE_10.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/FRONTEND_STAGE_11.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/FRONTEND_STAGE_12.md` | INCLUDE after review | Stage 12 current architecture/setup/test/security/manual/readiness/handoff documentation |
| `??` | `docs/FRONTEND_STAGE_2.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/FRONTEND_STAGE_3.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/FRONTEND_STAGE_4.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/FRONTEND_STAGE_5.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/FRONTEND_STAGE_6.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/FRONTEND_STAGE_7.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/FRONTEND_STAGE_8.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/FRONTEND_STAGE_9.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/GIT_HANDOFF_STAGE_12.md` | INCLUDE after review | Stage 12 current architecture/setup/test/security/manual/readiness/handoff documentation |
| ` M` | `docs/MIGRATION.md` | INCLUDE after review | Stage 12 current architecture/setup/test/security/manual/readiness/handoff documentation |
| `??` | `docs/PUZZLE_DOM_INVENTORY_STAGE_4.md` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `docs/RELEASE_HANDOFF.md` | INCLUDE after review | Stage 12 current architecture/setup/test/security/manual/readiness/handoff documentation |
| ` M` | `docs/TESTING.md` | INCLUDE after review | Stage 12 current architecture/setup/test/security/manual/readiness/handoff documentation |
| ` M` | `frontend/index.html` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `frontend/package.json` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/scripts/sync-assets.mjs` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` D` | `frontend/scripts/sync-legacy.mjs` | INCLUDE deletion after review | Stage 10 retired native loader/page; retain starting deletion |
| ` M` | `frontend/src/App.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/collaboration/CollaborativeConstructionPanel.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/collaboration/CollaborativeGraph.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12; focused Stage 12 keyboard/status change layered on top |
| `??` | `frontend/src/collaboration/GenericCollaborativeGraph.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/collaboration/HighlightGuide.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/collaboration/NodeDetail.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/collaboration/RecentMoves.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/collaboration/TurnControls.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/collaboration/geometry.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/collaboration/model.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/collaboration/types.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/collaboration/useConstruction.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/components/AuthenticationScreen.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/components/GameManagement.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/components/GenericProposalForm.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `frontend/src/components/LegacyGameHost.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/components/MainNavigation.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/components/NativeScreens.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/components/ScreenFeedback.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/components/WorkspaceChrome.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/components/workspace-model.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/discussion/ChatPanel.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/discussion/CorrectionsPanel.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/discussion/DiscussionPanel.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/discussion/model.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/discussion/types.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/discussion/useChatDraft.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/discussion/usePhaseMutation.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/hooks/useAction.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/hooks/usePageScroll.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `frontend/src/main.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` D` | `frontend/src/pages/LegacyGamePage.tsx` | INCLUDE deletion after review | Stage 10 retired native loader/page; retain starting deletion |
| `??` | `frontend/src/puzzle/ArgumentCard.tsx` | INCLUDE after review | Existing native card; Stage 12 adds explicit keyboard tabindex for WebKit |
| `??` | `frontend/src/puzzle/DragPreview.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/EventCluster.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/GraphCanvas.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/GraphNode.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/GraphViewport.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/PuzzleBoard.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12; focused Stage 12 keyboard/status change layered on top |
| `??` | `frontend/src/puzzle/StoryPanel.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/arguments.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/geometry.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/measureGraph.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/model.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/types.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/usePuzzleDraft.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/usePuzzleImages.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/usePuzzlePointer.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12; focused Stage 12 keyboard/status change layered on top |
| `??` | `frontend/src/puzzle/usePuzzleViewport.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/puzzle/viewport.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/results/FeedbackNotifications.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/results/ResultsGraph.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/results/ResultsPanel.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/results/SolutionReview.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/results/types.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/results/useResultsGeometry.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/services/api.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/services/legacy-markup.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `frontend/src/services/realtime.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/state/session.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/state/workspace.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `frontend/src/styles/migration.css` | INCLUDE after review | Existing migration source/docs; Stage 12 adds native focus outlines only |
| `??` | `frontend/src/submissions/AllSubmissionsView.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/ComparisonWorkspace.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/EventLens.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/GraphLens.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/SourceLens.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/SubmissionGallery.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/SubmissionGraph.tsx` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/context.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/geometry.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/reference.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/types.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/useGraphViewport.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/submissions/useSubmissionGeometry.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| `??` | `frontend/src/types/contracts.ts` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `frontend/tsconfig.app.tsbuildinfo` | EXCLUDE generated | Already modified at baseline; restored to exact starting bytes, not reset to HEAD |
| ` M` | `multiplayer.js` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `package-lock.json` | REVIEW / exclude automatic commit | Pre-existing removal of libc metadata on optional Linux binary entries; unrelated tool churn, not a Stage 12 dependency change |
| ` M` | `package.json` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |
| ` M` | `scripts/frontend-files.cjs` | INCLUDE after review | Existing migration source/docs; not authored by Stage 12 |

## Ignored / excluded files and directories

The baseline ignored-directory inventory (directory-collapsed, not individual installed/generated files) was:

```
backend/dist/
backend/node_modules/
data/
dist/
frontend/dist/
frontend/node_modules/
frontend/public/
frontend/public/mosaic/
frontend/public/standalone/
node_modules/
shared/dist/
test-results/
test/migration-stage10/
test/migration-stage11/
```

Additional Stage 12 local output: `test/migration-stage12/**`; `/private/tmp/stage12-*` diagnostics/patches/logs/traces; isolated stores/screenshots under the temp artifact directories named in the report; external `~/Library/Caches/ms-playwright/firefox-1538` and `webkit-2336`. Keep local tests ignored as requested. Do not commit real or fixture stores, bearer tokens, private student data, test reports/traces, browser caches, dependencies or generated application bundles.

Generated outputs to exclude: root `dist/`, `frontend/dist/`, `backend/dist/`, `shared/dist/`, `frontend/public/{mosaic,standalone,legacy}/`, node_modules, all build reports/caches. Four generated files are currently **tracked**: `frontend/tsconfig.app.tsbuildinfo`, `frontend/tsconfig.node.tsbuildinfo`, `frontend/vite.config.js`, `frontend/vite.config.d.ts`. Stage 12 restores their exact initial bytes after builds. Adding an ignore pattern alone would not untrack them; any cleanup needs a separate reviewed change. Do not accidentally stage regenerated config/build metadata.

`data/game_store.json` and all data/ remain excluded; baseline/final real store SHA256 is recorded in Stage 12. `.env`, backend/.env, .env.* and .DS_Store remain excluded. `.env.example` is an allowed template. No new secrets file was introduced.

Important test distinction: original versioned `test/browser/**` and `test/game_engine.test.js` remain tracked despite the broad `test/` ignore rule. Stage 10–12 native suites are ignored/untracked. Do not omit their existence from handoff, assume a clean checkout contains them, or force-add them without approval. Archive/review them and approve an explicit test/CI versioning change before release.

## Unrelated or generated pre-existing changes

- `package-lock.json`: 42 removed optional Linux platform libc metadata lines at baseline; no Stage 12 package version/dependency edits. Preserve pending diff and review provenance/clean-install implications separately; do not automatically fold unrelated lockfile churn into migration commits.
- `frontend/tsconfig.app.tsbuildinfo`: pre-existing generated modification; exclude from intended source commit, preserve exact starting bytes. Other tracked generated config/metadata were unchanged at baseline and are restored.
- Remaining listed root/client files are consistent with earlier migration compatibility work; they are retained rather than labeled safe deletions just because native React no longer imports them. `app.js` and multiplayer imports/build lists depend on the new adapter files if the separate application is retained.
- No additional unrelated source change was identified by the fresh manifest comparison. This does not authorize discarding an unfamiliar pre-existing diff.

## Proposed commit strategy — approval required, NOT EXECUTED

1. Review the coherent interdependent existing Stages 2–11 migration as one buildable source change, including new native folders, session/API/realtime transforms, asset scripts/root scripts, retired native entry deletions, retained standalone bridge import files and stage reports. Suggested message: **`feat(frontend): complete native React MOSAIC workspace migration`**. Exclude generated metadata, runtime data, local tests and unrelated lockfile churn. If split further, first demonstrate each intermediate commit builds/runs both retained entries; do not create broken partial-runtime commits merely to match historical stages.
2. Review Stage 12 keyboard changes separately if staging hunks against the reviewed migration baseline is practical: **`fix(a11y): support keyboard graph connections on native boards`**. Depends on the native puzzle/construction/viewport migration and corresponding tests.
3. Review standalone acknowledgement only: **`fix(standalone): acknowledge saved initial proposals safely`**. Preserve existing compatibility hunks in the same file; avoid accidentally including/excluding them through whole-file staging.
4. Review current README/architecture/testing/handoff inventory and readiness report: **`docs: record MOSAIC release readiness and operational blockers`**. Depends on verified final results; do not publish stale draft counts.
5. Separately approve durable source-control/CI inclusion of native regression suites and approved backend security changes, e.g. **`test: version native MOSAIC release regression coverage`** and **`fix(security): revalidate sockets and restrict graph broadcasts`**. These are future proposed tasks, not implemented commits or a backend patch in this stage.

Do not use `git add .` as a substitute for the per-file review. No new branch was created. If a later branch is requested, follow the repository/app `codex/` naming convention unless the user specifies a name. No commit strategy has been executed; release remains gated by the report's security, cross-browser, accessibility/hardware, operations and capacity findings.
