"""Build a Story Builder game JSON from SIM pipeline outputs.

Example:
    python game_ui/build_game_data.py \
        --events output/story_run/story_events.json \
        --images output/story_run/story_images.json \
        --out game_ui/story_game.json
"""

import argparse
import json
import os


def _load_json(path):
    with open(path, "r") as f:
        return json.load(f)


def _as_list(value):
    if value is None:
        return []
    if isinstance(value, list):
        return [item for item in value if item]
    return [value] if value else []


def _clean(value):
    if value in (None, "null", "None"):
        return ""
    return value


def _normalize_event(raw, index):
    paragraph_index = raw.get("paragraph_index")
    if paragraph_index is None:
        paragraph_index = index
    image_index = raw.get("image_index", raw.get("scene_index", paragraph_index))
    return {
        "id": raw.get("id", f"event-{index + 1}"),
        "order": raw.get("order", index),
        "trigger": raw.get("trigger", f"Event {index + 1}"),
        "description": (
            raw.get("event")
            or raw.get("description")
            or raw.get("sentence")
            or raw.get("paragraph")
            or raw.get("trigger")
            or ""
        ),
        "source_text": (
            raw.get("paragraph")
            or raw.get("sentence")
            or raw.get("description")
            or raw.get("trigger")
            or ""
        ),
        "agent": _as_list(raw.get("agent")),
        "patient": _as_list(raw.get("patient")),
        "location": _clean(raw.get("location")),
        "time": _clean(raw.get("time")),
        "paragraph_index": paragraph_index,
        "image_index": image_index,
        "scene_index": image_index,
    }


def _normalize_scene(raw, index):
    image_path = (
        raw.get("image_path")
        or raw.get("final_image_path")
        or raw.get("base_image_path")
        or raw.get("modified_image_path")
        or ""
    )
    image_index = raw.get("image_index", raw.get("scene_index", index))
    return {
        "id": raw.get("id", f"scene-{index + 1}"),
        "order": raw.get("order", image_index),
        "title": raw.get("title") or raw.get("scene_title") or f"Scene {index + 1}",
        "text": raw.get("text") or raw.get("scene_text") or raw.get("description") or "",
        "image_path": image_path,
        "image_name": os.path.basename(image_path) if image_path else "",
    }


def build_game_data(events_path, images_path=None, title=None, story_path=None):
    events_data = _load_json(events_path)
    image_data = _load_json(images_path) if images_path else []
    story = ""
    if story_path:
        with open(story_path, "r") as f:
            story = f.read()

    raw_events = events_data if isinstance(events_data, list) else events_data.get("events", [])
    if isinstance(image_data, list):
        raw_scenes = image_data
    else:
        raw_scenes = image_data.get("scenes") or image_data.get("images") or []

    events = [_normalize_event(event, index) for index, event in enumerate(raw_events)]
    scenes = [_normalize_scene(scene, index) for index, scene in enumerate(raw_scenes)]

    if not scenes:
        max_scene = max([event["scene_index"] for event in events], default=0)
        scenes = [
            {
                "id": f"scene-{index + 1}",
                "order": index,
                "title": f"Scene {index + 1}",
                "text": "",
                "image_path": "",
                "image_name": "",
            }
            for index in range(max_scene + 1)
        ]

    return {
        "title": title or os.path.splitext(os.path.basename(events_path))[0],
        "story": story,
        "events": events,
        "scenes": scenes,
    }


def main():
    parser = argparse.ArgumentParser(description="Build SIM Story Builder game data.")
    parser.add_argument("--events", required=True, help="Path to *_events.json.")
    parser.add_argument("--images", help="Path to image prompt metadata JSON.")
    parser.add_argument("--out", required=True, help="Output game JSON path.")
    parser.add_argument("--title", help="Display title for the game.")
    parser.add_argument("--story", help="Optional path to the source story text.")
    args = parser.parse_args()

    game_data = build_game_data(args.events, args.images, args.title, args.story)
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "w") as f:
        json.dump(game_data, f, indent=2)
        f.write("\n")
    print(
        "Wrote {out} with {events} events and {scenes} scenes.".format(
            out=args.out,
            events=len(game_data["events"]),
            scenes=len(game_data["scenes"]),
        )
    )


if __name__ == "__main__":
    main()
