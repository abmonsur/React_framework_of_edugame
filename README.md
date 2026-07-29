# SIM Story Puzzle

Static UI for turning SIM event extraction plus sequential image outputs into
an educational missing-piece puzzle game.

The repository now also includes a rough multiplayer prototype. The original
single-player browser puzzle remains available on the same page, while the
multiplayer panel uses a local Node server for authentication, persistence,
phase control, turn order, proposal validation, scoring, correction approvals,
and final results.

## Quick Play Guide

Start the game from this directory:

```bash
python3 -m http.server 8035
```

Then open:

```text
http://localhost:8035/
```

From this project folder, `python3 -m http.server` is intercepted by a local
wrapper and starts the multiplayer backend. That backend is required for login,
saved progress, join codes, puzzle submission, and teacher/student sessions.

### Teacher

1. Open the local URL and create or log in with a **Teacher** account.
2. Create a game, or use the seeded sample game.
3. In **Teacher Setup**, import a SIM ZIP containing `story.txt`,
   `events.json`, and optional `images/`.
4. Share the game join code with students.
5. Set the phase to **Initial Proposals** when students should work on the
   puzzle.
6. Watch each student's saved puzzle progress and submitted puzzle proposals in
   the game view.
7. Move the class through **Collaborative Construction**, **Scoring and
   Discussion**, **Corrections**, and **Final Results**.

### Student

1. Open the same local URL in any browser and create or log in with a
   **Student** account.
2. Enter the teacher's join code.
3. Work on the puzzle board. Progress is saved per student and restored after a
   reload or browser switch.
4. During **Initial Proposals**, click **Submit puzzle** to send the current
   puzzle itself to the teacher.
5. During **Collaborative Construction**, review proposals and, on your turn,
   execute one of your own submitted proposals.
6. During **Corrections**, choose and approve corrections for graph nodes you
   own.
7. Review the final score and participation report in **Final Results**.

## Current Architecture

- `index.html`, `styles.css`, and `app.js` preserve the existing single-player
  SIM story graph puzzle.
- `multiplayer.js` is a vanilla browser client for the multiplayer prototype.
- `server.js` serves the static files and exposes JSON API routes.
- `game_engine.js` contains the server-owned game rules and scoring logic.
- `data/game_store.json` is created by the server and stores users, sessions,
  games, graph data, puzzle progress, proposals, chat, scores, corrections, and
  approvals.
- `test/game_engine.test.js` covers the staged multiplayer behavior with
  Node's built-in test runner.

## How the Game Works

The game teaches narrative comprehension by asking the player to read a story
and complete missing event-argument nodes in a visual relationship graph.

SIM provides two inputs:

- `extract_event_graph.py` produces ordered narrative events. Each event has a
  trigger, description, agent, patient, location, time, and paragraph index.
- `discontinuity_buckets.py` produces scene image metadata. Each scene can have
  text, prompt information, and a generated image path.

The UI combines those into playable scene relationship graphs:

- Events keep their original `order`, which is the answer key for sequencing.
- Events are assigned to images with `image_index` from `events.json`.
- Scenes display generated images when available. If no image is loaded, the UI
  shows a scene placeholder so the game still works with event-only output.
- The generated images are shown as a sequential storyboard strip before the
  puzzle, so students can use the visual story as evidence.
- In each puzzle scene, action is the center of a relationship graph. Agent,
  patient, place, and time are graph nodes connected by labeled edges such as
  does, acts on, happens at, and happens when.
- Each graph shows only the generated image or scene placeholder plus
  event-argument nodes. The event description is hidden so students infer the
  arguments from the visual evidence.
- Event arguments outside each central action become movable puzzle-piece boxes
  on one whole-story puzzle board.
- Event-argument pieces come from the extraction schema: action/trigger, agent,
  patient, location, and time.
- The puzzle board also adds 20% more movable decoy pieces. These are generated
  as semantically close but inaccurate labels, such as `plythene` for `plastic`,
  and can be placed into slots like normal pieces.

The player flow is:

1. Read the story in the story panel.
2. Study the generated image sequence as a visual version of the story.
3. Use each scene image and relationship graph as clues for event arguments.
4. Move event-argument boxes around the whole-story board and place them onto
   the matching graph edge endpoint.
5. Check the puzzle. The completed player graph is scored against the answer
   graph.
6. Use **Review** to see every event with all extracted arguments visible.

Scoring compares the player's completed graph to the generated answer graph:

- The scorer builds `groundTruth` and `player` graphs after **Check Puzzle**.
- Ground-truth edges are matched to player edges by edge `id`. Edges without an
  `id` are matched by relation label plus occurrence order.
- Each matched edge compares the connected source and target node labels.
- Node labels are scored with MiniLM sentence embeddings when the browser can
  load the model. The default scoring model is
  `sentence-transformers/all-MiniLM-L6-v2`; the browser UI uses the compatible
  `Xenova/all-MiniLM-L6-v2` Transformers.js model. If the model cannot load,
  the UI falls back to exact/token label similarity so the game remains usable.
- Each edge score is `(source similarity + target similarity) / 2`.
- The overall score is the average of all ground-truth edge scores.
- Missing matching player edges score `0.0`.
- Extra player edges are reported as `playerExtraEdgeCount`, but do not directly
  reduce the average except by failing to match expected edges.
- Direction matters. The generic scorer supports an `undirected` option, but the
  UI uses directed scoring.
- `correctEdgeCount` only counts edges whose score is exactly `1.0`.

Starting a new puzzle resets the movable boxes on the whole-story board.

This makes the UI useful both as a game and as a debugging surface for the SIM
pipeline: if extracted arguments are unclear, missing, or poorly aligned with
images, that will be visible in the activities.

## Use

For multiple browsers or multiple accounts, start the shared local server from
this directory:

```bash
node server.js
```

If port `8000` is already in use, the server automatically tries the next
available port up to `8010`. Use the URL printed by `node server.js`.

Open the printed URL in every browser, for example:

```text
http://localhost:8000/
```

If you type the static-server command from this directory, the project now
intercepts it and starts the same Node multiplayer backend on the requested
port:

```bash
python3 -m http.server 8031
```

Then open:

```text
http://localhost:8031/
```

`npm start` is only a shortcut for the same server command:

```bash
npm start
```

Do not use an unrelated static localhost server for multiplayer login or join
codes. A plain static server can show the single-player page, but it cannot
share accounts or games across browsers:

```bash
python3 -m http.server 8020 --bind 127.0.0.1
```

Sample credentials are seeded on first server start:

- Teacher: `teacher` / `teacher123`
- Students: `maya`, `liam`, `noah` / `student123`
- Join code: `RIVER7`

The sample game includes three assigned source texts, student-owned graph
nodes, starting edges, gold-standard edges, one wrongly labeled edge, one
reversed edge, and additional missing gold edges.

The multiplayer flow is:

1. Register or log in as a teacher or student.
2. Teachers create a game or use the sample game and share the join code.
3. Teachers build the multiplayer game once from a SIM ZIP in **Teacher Setup**. The ZIP
   import reads `story.txt` and `events.json`, accepts `images/` when present,
   creates imported source text, graph nodes, and gold-standard edges, and saves
   them to the multiplayer game. This same import also renders the puzzle board
   for the teacher and for students who join with the code.
4. Teachers can still manually add source texts, nodes, starting edges, gold
   edges, and assignments after import.
5. In **Initial Proposals**, students see only their assigned text and nodes,
   build the puzzle on the board, and click **Submit puzzle** to send that
   puzzle itself as a private proposal. Student and teacher puzzle progress is
   saved separately.
6. In **Collaborative Construction**, students see the shared graph, all
   proposals, ownership, chat, and turn order. On their turn, students can
   execute one of their own Phase 1 proposals.
7. In **Scoring and Discussion**, the server scores the graph against the gold
   graph with precision, recall, and F1, and marks incorrect, missing, reversed,
   and wrongly labeled edges. Editing is disabled and chat remains available.
8. In **Corrections**, students use round-robin turns to choose one of three
   correction options. A correction is applied only after every affected node
   owner approves it. Using hints reduces correction points.
9. In **Final Results**, the server reports Phase 2 accuracy, final graph
   accuracy, hint penalties, team score, and individual participation.

### Multiplayer ZIP Import

The multiplayer ZIP import uses the same core format as the original
single-player upload:

- `story.txt`: full source story text.
- `events.json`: event extraction data. It may be either an array of events or
  an object with an `events` array.
- `images/`: optional for multiplayer import. Image files are counted and
  preserved in import metadata, but the multiplayer graph view currently uses
  the text/event graph and does not display scene images.

Each imported event becomes one action node. Event arguments become graph nodes:

- `agent` creates a `does` edge from the action.
- `patient` creates an `acts on` edge from the action.
- `location` creates a `happens at` edge from the action.
- `time` creates a `happens when` edge from the action.

Imported edges become the gold-standard graph. The shared starting graph is
empty by default so students can propose and construct the graph. The teacher
can manually add starting edges after import if the session should begin with a
partially built graph.

Imported source text and nodes are assigned to all current and future students
by default, so a student who joins later with the code can see the imported
content and can propose graph changes involving imported nodes.

Run tests:

```bash
npm test
```

For the original standalone single-player static puzzle only, a plain static
server still works, but it does not support login, multiplayer persistence, or
student join codes:

```bash
python -m http.server 8000
```

Open:

```text
http://localhost:8000/
```

Upload one ZIP file in the setup panel.

Required ZIP contents:

- `story.txt`: the full source story as plain text.
- `events.json`: the extracted event/event-argument JSON. This is the file
  that lists each event, its trigger/action, agent, patient, location, time,
  and `image_index`.
- `images/`: generated scene image files, such as PNG, JPG, or WebP.

The UI sorts the files in `images/` by filename and treats them as the scene
sequence. Each event in `events.json` must include `"image_index"` so the UI
knows which image that event belongs to. For example, an event with
`"image_index": 0` is associated with the first sorted image in `images/`, and
an event with `"image_index": 1` is associated with the second sorted image.

Recommended image names are `scene_01.png`, `scene_02.png`, `scene_03.png`,
and so on, so the sorted order is clear.

## Build Combined Game Data

```bash
python game_ui/build_game_data.py \
  --story "texts/story.txt" \
  --events "output/run/story_events.json" \
  --images "output/run/story_image_metadata.json" \
  --out "game_ui/story_game.json"
```

The image metadata can be the JSON produced by `discontinuity_buckets.py`; the
UI reads `final_image_path`, `base_image_path`, `modified_image_path`, or
`image_path`.
