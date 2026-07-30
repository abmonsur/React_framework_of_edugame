# SIM Story Puzzle

Local multiplayer graph-puzzle game for SIM event extraction output. A teacher
imports a SIM ZIP, students solve a missing-piece event graph puzzle, and the
class collaboratively builds a shared graph that is scored against the ZIP gold
graph.

## Run Locally

Start the backend from this directory:

```bash
npm start
```

Then open the printed URL, usually:

```text
http://localhost:8000/
```

`python3 -m http.server <port>` is intercepted in this repo and starts the same
backend. Multiplayer needs the Node backend for login, persistence, join codes,
saved puzzle progress, proposals, scoring, and corrections.

Seeded sample credentials:

- Teacher: `teacher` / `teacher123`
- Students: `maya`, `liam`, `noah` / `student123`
- Sample join code: `RIVER7`

## SIM ZIP Format

Teacher import expects:

- `story.txt`: full source story text.
- `events.json`: event extraction data, either an array or `{ "events": [...] }`.
- `images/`: optional scene images.

Each event should include a trigger/action plus event arguments such as `agent`,
`patient`, `location`, and `time`. Import creates:

- source text for students
- graph nodes
- `goldEdges`, the ground-truth solution graph
- puzzle data used by the student board and teacher solution board

The shared graph starts empty by default.

## How The Game Works

Each imported event becomes an action node. Event arguments become connected
graph nodes:

- `agent` -> `does`
- `patient` -> `acts on`
- `location` -> `happens at`
- `time` -> `happens when`

The teacher sees the ZIP ground-truth solution in the Puzzle section. Students
see the missing-piece puzzle board and submit their latest board as their
proposal. A student can resubmit; only their latest puzzle submission counts as
their current proposal.

The shared graph is built only during Collaborative Construction, when students
execute proposals on their turns. Executed proposal edges are added to
`sharedEdges`.

## Teacher Workflow

1. Log in as a teacher.
2. Create a game or select the sample game.
3. Import the SIM ZIP from the teacher-only upload in the game controls.
4. Share the join code with students.
5. Remove players from the roster if someone joined the wrong game.
6. Move the class through the phases.
7. In Proposals, score or rescore each student's submission.
8. Click a proposal to open the side review: it shows the solution graph and
   per-node scores for that student's submission.
9. Review final scoring and participation in Final Results.

## Student Workflow

1. Log in as a student.
2. Join with the teacher's code.
3. During Initial Proposals, solve the puzzle and click Submit puzzle.
4. During Collaborative Construction, execute one of your own proposals on your
   turn.
5. During Corrections, choose or approve corrections for nodes you own.
6. Review final score and participation in Final Results.

## Game Phases

**Setup**: Teacher imports the ZIP and shares the join code. Students can join,
but do not build the shared graph yet.

**Initial Proposals**: Students work individually and submit puzzle proposals.
Submissions are private and do not modify the shared graph.

**Collaborative Construction**: Students take turns executing their own
proposals. Executed edges are added to the shared graph.

**Scoring and Discussion**: The shared graph is scored against the ZIP gold
graph. The app reports correct, missing, reversed, wrongly labeled, and
incorrect edges.

**Corrections**: Students choose correction options. Required node owners must
approve corrections before they update the shared graph.

**Final Results**: The graph is scored again and the app reports final accuracy,
team score, hint penalties, and individual participation.

## Scoring

The app uses the shared server scoring logic in `game_engine.js`.

Proposal scoring:

- Teacher clicks Score submission or a proposal card in the Proposals tab.
- The proposal's submitted edges are scored against `goldEdges`.
- The score is stored on the proposal and shown with precision, recall, F1,
  correct/gold count, issue counts, and per-node scores.
- Clicking a proposal opens a side panel with the gold solution graph. Each node
  shows `correct incident gold edges / total incident gold edges`.

Shared graph scoring:

- In Scoring and Discussion, the server scores `sharedEdges` against `goldEdges`.
- In Final Results, the final `sharedEdges` are scored again.

Edge statuses:

- `correct`: source, target, and label match the gold edge.
- `missing`: a gold edge is absent from the submitted/shared graph.
- `reversed`: source and target are swapped but the label matches.
- `wrongly_labeled`: source and target match but the label differs.
- `incorrect`: no matching gold pattern is found.

Corrections can add points; using hints applies a penalty.

## Files

- `index.html`, `styles.css`, `app.js`: browser UI and standalone puzzle board.
- `multiplayer.js`: multiplayer client and local fallback.
- `server.js`: local backend and JSON API.
- `game_engine.js`: game rules, phases, proposals, scoring, corrections.
- `data/game_store.json`: local persisted users, sessions, games, progress.
- `test/game_engine.test.js`: Node test coverage.

## Tests

```bash
npm test
```
