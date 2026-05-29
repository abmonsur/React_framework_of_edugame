# Agent Project Tracker

This file is for Codex/agent use only. Update it after every project change.

## Current Goal

Build the SIM Story Puzzle UI as a 2D scene-graph puzzle. Players should move
whole argument node boxes around one shared whole-story graph board and place
them at the correct edge endpoints around the fixed event/action nodes.

## Current Interaction Model

- There is no separate argument options tray.
- Puzzle mode uses one large 2D whole-story board instead of separate boards
  for each event argument set.
- Each event action node is fixed inside an unframed layout group on that
  shared board; event groups should not appear as separate puzzle boxes.
- Argument nodes are movable whole boxes, including the role label and answer
  text, for example `Patient` plus its patient answer.
- Endpoint targets for hidden arguments are invisible snap areas only; no
  visible "drop node here" box should be shown.
- Releasing a movable node over an endpoint slot snaps it into that slot.
- Releasing a movable node elsewhere inside the whole-story board leaves it
  on the board.
- Releasing a movable node outside the whole-story board returns it to where
  it started.
- `Check Puzzle` scores each endpoint slot by matching the moved node's
  `data-argument-id` against the slot's accepted argument id.

## Important Files

- `index.html`: Page structure and puzzle/review containers.
- `styles.css`: Layout, graph board, node box, endpoint slot, and movement
  styling.
- `app.js`: Game data normalization, rendering, graph edge drawing, pointer
  movement, snapping, and scoring.
- `README.md`: User-facing description and usage notes.

## Last Verified

- `node --check app.js` passed after removing visible per-event cluster boxes.

## Change Log

- Removed visible per-event cluster frames so Puzzle mode reads as one giant
  shared puzzle box containing all events and all movable pieces.
- Converted Puzzle mode from separate event boards into one shared whole-story
  board with all event clusters and all argument pieces shuffled together.
- Added responsive layout rules for the shared board's event clusters.
- Removed visible "drop node here" target boxes; hidden endpoints are now
  transparent snap areas at the edge ends.
- Removed stationary role labels from hidden endpoint slots so the full
  role+answer argument box is the only visible movable node.
- Added this tracker file for agent-only project notes.
- Current UI has full argument boxes movable directly on each 2D graph board.
