import { StoryReview } from "../puzzle/StoryReview";
import type { PuzzleModel, Scene } from "../puzzle/types";

export function SolutionReview({model,scenes,identity,details=false}: {
  model: PuzzleModel; scenes: Scene[]; identity: string; details?: boolean;
}) {
  const events = model.data.events.map(event => ({
    id: event.id, trigger: event.trigger,
    description: details ? event.description || event.source_text : undefined,
    scene: scenes.find(scene => scene.order === event.scene_index) || scenes[event.scene_index],
    pieces: model.arguments.filter(arg => arg.eventId === event.id && arg.value.trim() && arg.value !== "Not specified"),
  }));
  return <StoryReview identity={identity} events={events} title={details ? "Study the complete graph" : "Teacher Solution Board"}/>;
}
