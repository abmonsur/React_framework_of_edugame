import { useEffect, useMemo, useState } from "react";
import { useAction } from "../hooks/useAction";
import { useSession } from "../state/session";
import { ErrorMessage } from "./ScreenFeedback";

/** Setup-only teacher control for deciding which word pieces need cited evidence. */
export function EvidenceRequirements() {
  const { game, user, activeTab, api, refresh } = useSession();
  const action = useAction();
  const pieces = game?.puzzleData?.semanticArguments || [];
  // Missing configuration identifies a pre-feature game, whose server rule was
  // that every piece required evidence. New imports explicitly store [].
  const configured = game?.puzzleData?.evidenceRequiredPieceIds ?? pieces.map(piece => piece.id);
  const [selected, setSelected] = useState<string[]>(configured);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setSelected(configured); setSaved(false); }, [game?.id, configured.join("|")]);
  const chosen = useMemo(() => new Set(selected), [selected]);
  if (!game || user?.role !== "teacher" || game.phase !== "setup" || activeTab !== "source" || !pieces.length) return null;
  const changed = selected.length !== configured.length || selected.some(id => !configured.includes(id));
  const toggle = (id: string) => { setSaved(false); setSelected(value => value.includes(id) ? value.filter(item => item !== id) : [...value, id]); };
  const save = () => void action.run(async () => {
    await api.games.evidenceRequirements(game.id, selected);
    await refresh();
    setSaved(true);
  });
  return <section id="mpEvidenceRequirements" className="mp-evidence-requirements" aria-labelledby="mpEvidenceRequirementsTitle">
    <div className="mp-evidence-requirements-heading"><div><span>OPTIONAL SETUP</span><h4 id="mpEvidenceRequirementsTitle">Choose pieces that require evidence</h4></div><strong>{selected.length} of {pieces.length} selected</strong></div>
    <p>Students will cite the story only when a connection uses a selected word piece. Leave pieces unchecked when a connection does not need evidence.</p>
    <div className="mp-evidence-requirement-actions"><button type="button" className="secondary" disabled={action.pending || !selected.length} onClick={() => { setSelected([]); setSaved(false); }}>Clear all</button><button type="button" className="secondary" disabled={action.pending || selected.length === pieces.length} onClick={() => { setSelected(pieces.map(piece => piece.id)); setSaved(false); }}>Select all</button></div>
    <div className="mp-evidence-piece-list">{pieces.map(piece => <label key={piece.id} className={chosen.has(piece.id) ? "is-required" : ""}><input type="checkbox" checked={chosen.has(piece.id)} disabled={action.pending} onChange={() => toggle(piece.id)} /><span><strong>{piece.value}</strong><small>{piece.occurrences.length} puzzle position{piece.occurrences.length === 1 ? "" : "s"}</small></span><em>{chosen.has(piece.id) ? "Evidence required" : "No evidence required"}</em></label>)}</div>
    <div className="mp-evidence-requirements-footer"><button type="button" disabled={action.pending || !changed} onClick={save}>{action.pending ? "Saving…" : "Save evidence requirements"}</button>{saved && !changed && <span role="status">Saved ✓</span>}</div>
    <ErrorMessage message={action.error}/>
  </section>;
}
