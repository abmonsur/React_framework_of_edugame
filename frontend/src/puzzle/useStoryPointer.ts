import type { RefObject } from "react";
import { usePuzzlePointer } from "./usePuzzlePointer";
import { dropPiece } from "./drop";
import { assignEvent, connect } from "./links";
import type { PuzzleModel, Snapshot } from "./types";

export function useStoryPointer(root: RefObject<HTMLElement | null>, enabled: boolean, model: PuzzleModel,
  change: (apply:(s:Snapshot)=>Snapshot)=>void, zoom:()=>number, interaction:(active:boolean)=>boolean) {
  const pointer = usePuzzlePointer(root,enabled,gesture => {
    if (gesture.kind === "piece") {
      change(s => dropPiece(model,s,gesture,root.current?.querySelector<HTMLElement>("[data-puzzle-board]"),zoom()));
    } else if (gesture.kind === "event" && gesture.over) {
      change(s => assignEvent(model,s,gesture.over!,gesture.id));
    } else if (gesture.kind === "connector" && gesture.over) {
      change(s => connect(s,gesture.id,gesture.over!));
    }
  },interaction);
  return {...pointer,
    assign:(key:string) => {
      if (enabled && pointer.selectedEvent) change(s => assignEvent(model,s,key,pointer.selectedEvent!));
      pointer.selectEvent(null);
    }};
}
