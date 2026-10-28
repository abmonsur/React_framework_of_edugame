import type { DiscussionGame, Issue } from "./types";
export const chatAllowed = (phase: string) => ["collaborative_construction","scoring_discussion","corrections","final_results"].includes(phase);
export const userName = (game: DiscussionGame, id: string) => game.players.find(player => player.id === id)?.username || id;
export const nodeLabel = (game: DiscussionGame, id: string) => game.nodes.find(node => node.id === id)?.label || id;
export const eventId = (id = "") => id.trim().includes(":") ? id.trim().split(":")[0] : id.trim();
export function eventLabel(game: DiscussionGame,id: string) {
  const event=game.puzzleData?.events.find(event=>event.id===id);
  if (!event) return nodeLabel(game,id);
  const order=Number(event.order ?? event.scene_index ?? (event as typeof event & {image_index?:number}).image_index);
  return `${Number.isFinite(order) ? `Event ${order+1}` : "Event"}: ${event.trigger || event.description || event.id}`;
}
export function discussionItems(game: DiscussionGame) {
  const groups=new Map<string,{eventId: string;label: string;count: number;issues: Issue[]}>();
  function add(issue: Issue) {
    for (const id of new Set([issue.edge?.source,issue.edge?.target,issue.expected?.source,issue.expected?.target].map(id=>eventId(id)).filter(Boolean))) {
      const item=groups.get(id) || {eventId:id,label:eventLabel(game,id),count:0,issues:[]};
      item.count++;if(item.issues.length<5)item.issues.push(issue);groups.set(id,item);
    }
  }
  for(const issue of game.scoring?.phase2?.edgeAnalyses || []) if(issue.status!=="correct")add({...issue,kind:"edge"});
  for(const issue of game.scoring?.phase2?.missingEdges || [])add({...issue,kind:"missing"});
  return [...groups.values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));
}
export const discussionFocus = (game: DiscussionGame) => String(game.discussion?.focusEventId || "").trim() || discussionItems(game)[0]?.eventId || "";
export function issueSummary(game: DiscussionGame,issue: Issue) {
  const status=({correct:"Correct",reversed:"Incorrect direction",wrongly_labeled:"Incorrect label",incorrect:"Incorrect",missing:"Missing"} as Record<string,string>)[issue.status || issue.kind || ""] || issue.status || "Issue";
  const edgeLabel=(edge: Issue["edge"])=>edge ? `${nodeLabel(game,edge.source)} ${edge.label} ${nodeLabel(game,edge.target)}` : "Unknown edge";
  return `${status}: ${edgeLabel(issue.edge)}.${issue.expected ? ` Expected: ${edgeLabel(issue.expected)}.` : ""}`;
}
