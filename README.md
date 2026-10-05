# MOSAIC GAME

MOSAIC GAME is a classroom multiplayer graph game. A teacher imports a SIM
story ZIP, students turn the story into event-argument graph proposals, and the
class collaborates to build, score, discuss, and correct a shared graph.

## Quick Start

Start the local server from this directory:

```bash
npm start
```

Open the URL printed by the server, usually:

```text
http://localhost:8000/
```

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

`index.html` is the committed, generated static document. Edit the source files
in `templates/`, then regenerate it with Node 20+ (Node 22 is used for validation):

```bash
npm run build:html
```

`templates/page.html` controls document order. Its `{{include: ...}}` placeholders
insert whole templates or named fragments from `dialogs-templates.html`; fragment
markers are build instructions and do not appear in the generated page. Keep
existing fragment positions and whitespace. Commit the templates and regenerated
`index.html` together. The browser continues loading the complete static document.

Run tests with:

```bash
npm test
```

Important files:

- `index.html`, `styles.css`, `app.js`: browser UI and puzzle board.
- `multiplayer.js`: multiplayer client behavior and local fallback.
- `server.js`: local backend and JSON API.
- `game_engine.js`: game phases, proposals, scoring, corrections, and seeded
  sample data.
- `test/game_engine.test.js`: Node test coverage.
