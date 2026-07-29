# About the Game

This project has two experiences on the page:

1. The original single-player SIM story puzzle.
2. A rough multiplayer graph prototype with roles, phases, proposals, scoring, and corrections.

The multiplayer prototype is the main mode for collaborative play.

## How to Play

### Teacher Flow

1. Log in as a teacher.
2. Create a game or use the sample game.
3. Share the join code with students.
4. Build the multiplayer game once from a SIM ZIP in **Teacher Setup**, or manually add source texts, graph nodes, starting edges, gold-standard edges, text assignments, and node ownership.
5. Move the game to **Initial Proposals** when students should start playing.

### Student Flow

1. Log in as a student.
2. Join a game with the join code.
3. In **Initial Proposals**, students only see their assigned text and owned nodes.
4. Build the puzzle graph on the board and submit that board as a private proposal. A proposal must involve at least one node the student owns.
5. In **Collaborative Construction**, everyone sees the shared graph, all proposals, ownership, chat, and turn order.
6. On their turn, a student may execute one of their own Phase 1 proposals.
7. In **Scoring and Discussion**, graph editing stops but chat stays open.
8. In **Corrections**, players take turns selecting correction options. A correction is applied only after every affected node owner approves it.
9. In **Final Results**, the game shows team and individual outcomes.

## Game Phases

### 1. Initial Proposals

Each player privately proposes graph changes involving at least one node they own.

Players cannot see other players' proposals during this phase, and chat is disabled.

### 2. Collaborative Construction

The game shows the shared graph, all submitted proposals, player ownership, chat, and turn order.

Turns use round-robin order. A player may only execute one of their own Phase 1 proposals.

### 3. Scoring and Discussion

The server compares the shared graph with the teacher's gold-standard graph.

Graph editing is disabled, but chat remains available.

### 4. Corrections

Turns use round-robin order again. Players select an incorrect edge and choose from three correction options.

A correction requires approval from every player who owns an affected node. Optional hints reduce the correction score.

### 5. Final Results

The final screen shows Phase 2 accuracy, final graph accuracy, hint penalties, team score, and individual participation.

## Graph Scoring

The server compares the shared graph to the teacher's gold graph.

An edge is correct only when all three parts match exactly:

```text
source node + target node + edge label
```

Direction matters.

The score uses:

```text
precision = correct shared edges / total shared edges
recall = correct shared edges / total gold edges
F1 = 2 * precision * recall / (precision + recall)
```

The scorer marks edge problems as:

- `correct`: source, target, and label match the gold edge.
- `missing`: a gold edge is absent from the shared graph.
- `reversed`: the same label and nodes are present, but the edge direction is backwards.
- `wrongly_labeled`: the source and target are correct, but the label is wrong.
- `incorrect`: the edge does not match any gold edge pattern.

## Correction Scoring

During corrections:

- A correct correction option is worth 10 points.
- Using a hint reduces that correction score by 3 points.
- Incorrect correction options are worth 0 points.
- Corrections require approval from every student who owns an affected node.

The prototype currently calculates the final team score with:

```text
team score = round(phase2 F1 * 50 + final F1 * 100 + correction points)
```

Final results also show individual participation:

- proposals submitted
- proposals executed
- chat messages
- corrections submitted
- corrections applied
- approvals given
- hints used

## Sample Game

The local server seeds a sample game on first start.

Sample credentials:

- Teacher: `teacher` / `teacher123`
- Students: `maya`, `liam`, `noah` / `student123`
- Join code: `RIVER7`

The sample includes assigned source texts, owned graph nodes, starting edges, gold-standard edges, one wrongly labeled edge, one reversed edge, and additional missing gold edges.

## ZIP-Built Multiplayer Games

The teacher ZIP import uses the same basic format as the original single-player upload:

- `story.txt`: full source story text.
- `events.json`: event extraction data, either as an array or as an object with an `events` array.
- `images/`: optional for multiplayer import. Images are counted, but the multiplayer graph view currently displays the text/event graph rather than scene images.

When a teacher imports a ZIP into a multiplayer game:

- The imported story becomes source text.
- Each event becomes an action node.
- Event arguments become graph nodes.
- Argument relationships become gold-standard edges.
- The shared starting graph begins empty by default.
- Imported content is assigned to all current and future students.
- The existing puzzle board is hydrated from the same server-saved ZIP data for the teacher and joined students.

This means students who join later with the game code can see the imported source text and nodes during **Initial Proposals**.
