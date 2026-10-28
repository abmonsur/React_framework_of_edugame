import { useSession } from "../state/session";
import { discussionItems,discussionFocus,eventLabel,issueSummary,userName } from "./model";
import { usePhaseMutation } from "./usePhaseMutation";
import type { DiscussionGame } from "./types";
export function DiscussionControls({game,teacher,pending,update}:{game:DiscussionGame;teacher:boolean;pending:boolean;update(focus:string,leader?:string):void}) {
  const focus=discussionFocus(game),leader=game.discussion?.leaderUserId||"";
  return <section className="mp-discussion-focus"><div className="mp-discussion-focus-heading"><div><strong>{eventLabel(game,focus)}</strong><span>Leader: {leader?userName(game,leader):"Unassigned"}</span></div>{teacher&&<label className="mp-discussion-leader"><span>Leader</span><select id="mpDiscussionLeaderSelect" value={leader} disabled={pending} onChange={event=>update(focus,event.target.value)}><option value="">Unassigned</option>{game.players.filter(player=>player.role==="student").map(player=><option key={player.id} value={player.id}>{player.username}</option>)}</select></label>}</div></section>;
}
export function DiscussionPanel() {
  const {game:raw,user}=useSession();const game=raw as DiscussionGame,mutation=usePhaseMutation();
  const items=discussionItems(game),focus=discussionFocus(game),teacher=user!.role==="teacher",canChange=teacher||game.discussion?.leaderUserId===user!.id;
  const update=(focusEventId:string,leaderUserId?:string)=>void mutation.run("discussion",{focusEventId,...(leaderUserId!==undefined?{leaderUserId}:{})});
  return <div id="reactDiscussionPanel" className="mp-stack" data-native-discussion="true" hidden={game.phase!=="scoring_discussion"}>{items.length?<><DiscussionControls game={game} teacher={teacher} pending={mutation.pending} update={update}/><div className="mp-discussion-priority-list">{items.map((item,index)=><article key={item.eventId} className={`mp-issue-card mp-discussion-item ${item.eventId===focus?"focused":""}`}><div className="mp-discussion-item-heading"><div><span className="mp-discussion-rank">#{index+1}</span><strong>{item.label}</strong></div><span className="mp-badge">{item.count} issue{item.count===1?"":"s"}</span></div><div className="mp-discussion-issue-list">{item.issues.map((issue,index)=><p key={index}>{issueSummary(game,issue)}</p>)}</div><button type="button" data-discussion-focus={item.eventId} disabled={mutation.pending||!canChange&&item.eventId!==focus} onClick={()=>{if(item.eventId!==focus)update(item.eventId);}}>{item.eventId===focus?"Focused in graph":"Focus graph"}</button></article>)}</div></>:<p>No scoring issues to discuss.</p>}{mutation.pending&&<p role="status">Updating discussion…</p>}{mutation.error&&<p className="status-line error" role="alert">{mutation.error}</p>}</div>;
}
