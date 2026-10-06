# MOSAIC GAME

MOSAIC GAME is a classroom multiplayer graph game. A teacher imports a SIM
story ZIP, students turn the story into event-argument graph proposals, and the
class collaborates to build, score, discuss, and correct a shared graph.

## Quick Start

Use Node.js 20 or newer (Node 22.19.0 is used for validation). Install dependencies
and start the local server from this directory:

```bash
npm install
npm run dev
```

For production or local use of a built frontend, run `npm run build`, then
`npm start`. Startup requires a complete existing build and never builds automatically.

Open the URL printed by the server, usually:

```text
http://localhost:8000/
```

The server is intended for local/demo use and is not ready for untrusted or
public users. Account registration/ownership hardening remains required before
deployment. Static frontend requests are restricted to approved files in `dist/`.

Seeded sample login info:

- Teacher: `teacher` / `teacher123`
- Students: `maya`, `liam`, `noah` / `student123`
- Sample join code: `RIVER7`

## How to Play

The game is designed for one teacher and multiple students.

1. The teacher creates or opens a game and shares the join code.
2. Students log in, join the game, and wait for the teacher to start the first
   phase.
3. Students use the puzzle board to submit private initial graph proposals.
4. The class takes turns adding proposal edges to the shared graph.
5. The app scores the shared graph against the teacher's gold graph.
6. Students discuss mistakes, submit corrections, approve corrections, and view
   final results.

## Teacher Flow

1. Log in with a teacher account.
2. Create a game by uploading a SIM ZIP, or select the sample game.
3. Share the game join code with students.
4. In Setup, wait for students to join. Remove any player who joined the wrong
   game.
5. Click Next phase to move to Initial Proposals.
6. During Initial Proposals, students solve their own puzzle boards and submit
   proposals. You can review and score submissions in the Proposals section.
7. Move to Collaborative Construction when the class is ready to build the
   shared graph.
8. During Scoring and Discussion, review precision, recall, F1, and edge issue
   labels with the class.
9. During Corrections, students choose fixes and required node owners approve
   them.
10. Move to Final Results to see the final team score and individual
    participation.

## Student Flow

1. Log in with a student account.
2. Enter the teacher's join code and open the game.
3. During Initial Proposals, read your assigned story text and solve the puzzle
   board.
4. Drag event cards onto the board, place argument pieces into empty slots, and
   connect relation labels to the matching argument pieces.
5. Click Submit initial proposal. You can keep editing and resubmit while the
   phase is still open; only your latest submission counts.
6. During Collaborative Construction, wait for your turn. On your turn, execute
   one of your own proposal edges or a valid edge from your board.
7. During Scoring and Discussion, use the issue list and chat to understand what
   is correct, missing, reversed, wrongly labeled, or incorrect.
8. During Corrections, choose a correction when it is your turn. If a correction
   touches a node you own, approve it when prompted.
9. Review your contribution and the class score in Final Results.

## Puzzle Board Controls

- Drag event cards from the Events column onto the board.
- Drag argument pieces from the Arguments column into matching empty slots.
- Drag a relation label or line from an action node to an argument piece to make
  the connection count.
- Use Check Puzzle in standalone puzzle mode to score your current board.
- Use Submit initial proposal in multiplayer Initial Proposals to send your
  board to the teacher.
- Use New Puzzle or Reset Puzzle to reshuffle the board.
- Use the zoom slider, plus/minus buttons, mouse wheel, and board panning to
  navigate large graphs.
- Use Show images when the imported ZIP includes scene images.

## Game Phases

**Setup**: The teacher prepares the game and shares the join code. Students can
join, but gameplay has not started.

**Initial Proposals**: Students privately build puzzle-board proposals. Chat is
off, and students cannot see each other's proposals.

**Collaborative Construction**: Students take turns executing proposal edges.
Executed edges are added to the shared graph. Chat is available.

**Scoring and Discussion**: The app scores the shared graph against the gold
graph. Editing stops, but discussion stays open.

**Corrections**: Students choose correction options. Corrections that affect
owned nodes require approval from the affected node owners. Hints are available
but apply a penalty.

**Final Results**: The app shows final graph accuracy, team score, hint
penalties, correction points, and individual participation.

## Scoring

An edge is correct only when its source node, target node, label, and direction
match the gold graph.

The app reports:

- Precision: correct shared edges divided by all shared edges.
- Recall: correct shared edges divided by all gold edges.
- F1: the combined precision and recall score.
- Correct, missing, reversed, wrongly labeled, and incorrect edge counts.

Correction scoring:

- Correct correction option: 10 points.
- Hint used: 3 point penalty.
- Incorrect correction option: 0 points.

## SIM ZIP Format

Teacher import expects a ZIP with:

- `story.txt`: the full source story as plain text.
- `events.json`: event extraction data, either an array or `{ "events": [...] }`.
- `images/`: optional scene images.

Each event should include a trigger or action plus event arguments such as
`agent`, `patient`, `location`, and `time`.

Imported relationships become graph edges:

- `agent` -> `does`
- `patient` -> `acts on`
- `location` -> `happens at`
- `time` -> `happens when`

## Development

Edit HTML in `templates/`, JavaScript in `app.js`, `multiplayer.js` and `client/`,
and CSS in `styles.css` and `styles/`. There is no repository-root `index.html`.
Do not edit `dist/`: it is generated, gitignored frontend output. The server
serves approved frontend files only from `dist/`.

For normal development:

```bash
npm run dev                    # Build, then start
```

After source changes, stop the server and rerun this command; there is no watcher.
For a production/local built workflow:

```bash
npm run build                  # Generate the complete 44-file dist frontend
npm start                      # Require the existing complete build
```

`templates/page.html` controls document order. Its `{{include: ...}}` placeholders
insert whole templates or named fragments from `dialogs-templates.html`; fragment
markers do not appear in generated HTML. Keep existing fragment positions and
whitespace. Edit templates, then run `npm run build` or `npm run dev`.

`npm run build:html` is a focused command that only regenerates `dist/index.html`.
It does not copy the other 43 frontend files; an HTML-only build cannot start the
server. The browser URL `/index.html` still serves the built document.

### Tests

```bash
npm test                       # Engine/import tests
npm run test:browser            # Chromium regression suite
npm run test:browser:headed     # Same suite with visible browsers
npm run test:all                # Engine/import and browser suites
```

Before running browser tests for the first time, install Chromium with
`npx playwright install chromium`. See [browser-test documentation](test/browser/README.md)
for setup, isolated temporary game stores, traces and coverage.

The established baseline is 21 engine/import passes and 8 browser passes with
1 known, intentionally unskipped Results shared-graph zero-geometry failure.
The browser suite and `test:all` therefore exit unsuccessfully at this baseline.

### Source ownership

- `app.js`: puzzle composition and startup.
- `multiplayer.js`: multiplayer composition, startup and render orchestration.
- `client/`: feature modules grouped into `core/`, `session/`, `workspace/`,
  `multiplayer/`, `puzzle/`, `comparison/` and `graphs/`.
- `styles.css`: ordered stylesheet entry point. `styles/` contains `base.css`,
  `workspace.css`, `navigation.css`, `session.css`, `graphs.css`, `proposals.css`,
  `comparison.css` and `puzzle.css`.
- `templates/` and `scripts/build-html.cjs`: HTML sources and generation of
  `dist/index.html`. `scripts/build.cjs` produces the complete frontend from the
  explicit allowlist in `scripts/frontend-files.cjs`. `dist/` is generated output.
- `server.js`: backend composition and startup.
- `backend/`: HTTP, persistence, ZIP import and extracted domain scoring.
- `game_engine.js`: game/domain rules and seeded sample data.
- `zip_import.js`: compatibility re-export of `backend/imports/zip.js`.
- `test/`: engine/import and browser regression tests.

### Optional Python tooling

`http/server.py` is compatibility tooling for workflows that run
`python3 -m http.server` from this repository. It launches the Node server;
Python options such as `--bind` and `--directory` do not configure it as they
would Python's normal static server. Run `npm run build` first; the wrapper has
the same complete-build requirement as `npm start`. Use `npm run dev` for normal
development.

`build_game_data.py` optionally converts SIM outputs into puzzle JSON for
development; it is not required for normal server startup. For example:

```bash
python3 build_game_data.py \
  --events output/story_run/story_events.json \
  --images output/story_run/story_images.json \
  --out output/story_game.json
```
