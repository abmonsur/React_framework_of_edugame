import { useEffect, useMemo, useState } from "react";
import type { Scene } from "./types";

export function usePuzzleImages(scenes: Scene[]) {
  const [owned, setOwned] = useState<{ source: Scene[]; urls: Map<Blob, string> } | null>(null);
  // Allocate resources after commit, so interrupted renders and Strict Mode
  // effect replay cannot leak an object URL created during render.
  useEffect(() => {
    const urls = new Map<Blob, string>();
    scenes.forEach(scene => {
      if (scene.image_blob instanceof Blob && !urls.has(scene.image_blob)) urls.set(scene.image_blob, URL.createObjectURL(scene.image_blob));
    });
    setOwned(urls.size ? { source: scenes, urls } : null);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [scenes]);
  return useMemo(() => scenes.map(scene => ({
    ...scene,
    image_url: scene.image_blob instanceof Blob
      ? owned?.source === scenes ? owned.urls.get(scene.image_blob) || "" : ""
      : scene.image_data_url || scene.image_url || scene.image_path || "",
  })), [scenes, owned]);
}
