import { useEffect, useLayoutEffect, useRef } from "react";
// Native page scroll is view metadata, separate from each graph's own viewport.
export function usePageScroll(identity: string, key: string) {
    const views = useRef(new Map<string, {
        left: number;
        top: number;
    }>()), current = useRef(key), restoring = useRef(false);
    useEffect(() => { views.current.clear(); const remember = () => { if (!restoring.current)
        views.current.set(current.current, { left: scrollX, top: scrollY }); }; window.addEventListener("scroll", remember, { passive: true }); return () => window.removeEventListener("scroll", remember); }, [identity]);
    useLayoutEffect(() => { current.current = key; restoring.current = true; let second = 0; const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => { const view = views.current.get(key); if (view)
        window.scrollTo(view.left, view.top); restoring.current = false; }); }); return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); }; }, [identity, key]);
}
