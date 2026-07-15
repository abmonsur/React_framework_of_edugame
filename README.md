# SIM Story Puzzle

Static UI for turning SIM event extraction plus sequential image outputs into
an educational missing-piece puzzle game.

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

Start a local static server from the repo root:

```bash
python -m http.server 8000
```

Open:

```text
http://localhost:8000/game_ui/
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
