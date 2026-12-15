export function SelectedEvent({ action }: { action: string }) {
  const name = action?.trim().replace(/^[*_`]+|[*_`]+$/g, "").trim();
  return <div className="mp-event-lens-selected-heading">
    <div><span>Selected Event:</span> <strong>{name || "Event"}</strong></div>
  </div>;
}
