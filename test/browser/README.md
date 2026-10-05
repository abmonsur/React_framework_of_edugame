# Browser regression baseline

Run with Node 20 or newer (the default shell on the initial test host used Node
18, while `/usr/local/bin/node` provided Node 22). Activate your supported Node
runtime before running:

```sh
npm ci
npx playwright install chromium
npm test
npm run test:browser
```

On that host, without changing the shell configuration:

```sh
env PATH="/usr/local/bin:$PATH" npm run test:all
```

The suite uses Chromium, one worker and no retries. Each test starts the real
`server.js` with `process.execPath`, `PORT=0` and a fresh `GAME_STORE_PATH` under
the OS temporary directory. It does not read or write the real classroom store,
reuse an existing server, or depend on existing accounts/data beyond the normal
seed installed into each temporary store. Teardown closes browsers, stops the
server and removes the temporary store.

Actors use separate browser contexts. API helpers arrange later phases and
inspect persisted results; the interactions under test use the existing UI.
Pointer tests exercise the board directly rather than calling application
functions. Assertions wait for observable state, including cross-client polls.

- `session-navigation.spec.js`: both role registrations, login errors, reload,
  logout, Home/My Games, joining, late poll responses and session expiry.
- `puzzle-construction.spec.js`: teacher ZIP import/solution, private board
  placement/connection/persistence, submission replacement/privacy, shared
  construction, turn locking, undo and reset.
- `lenses-lifecycle.spec.js`: role-specific lenses, graph zoom/scroll, scoring,
  discussion/leader/chat/moderation, owner approval and hints, final/completed
  results. Exercises imported and seeded graph paths.

Screenshots and traces for each actor plus server logs are retained on failure
under ignored `test-results/`. Open a trace with `npx playwright show-trace PATH`.
Uncaught browser exceptions fail a test. Existing application defects must be
reported separately; this suite must not fix application code or quietly turn
unexpected failures into passing tests.

The suite includes an unskipped `@known-defect` test for the seeded sample graph:
opening its shared graph from Results renders zero-sized arrows because geometry
was measured while the graph panel was hidden. This test deliberately remains
failing until a separately authorized application fix. It does not prevent the
discussion/corrections/results scenario from exercising the rest of the flow.
Its failure includes a geometry attachment, screenshots and a trace. Run the full
suite to retain visibility of the defect; do not treat a green filtered run as
a fully passing baseline.

This baseline covers one desktop Chromium viewport. Cross-browser/mobile visual
baselines, standalone embedding scoring and broad network failure testing are
outside this initial suite.
