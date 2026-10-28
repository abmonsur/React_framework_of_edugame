import { useState } from "react";
import { useSession } from "../state/session";
import { usePhaseMutation } from "./usePhaseMutation";
import { userName } from "./model";
import type { DiscussionGame,CorrectionChoice,Correction } from "./types";
export function CorrectionCard({choice,enabled,submit}:{choice:CorrectionChoice;enabled:boolean;submit(optionId:string):void}) {
  return <article className="mp-correction-card"><strong>{choice.prompt}</strong><p>Status: {choice.status||"open"}</p>{choice.options.map(option=><div className="mp-stack" key={option.id}><button type="button" data-choice-id={choice.id} data-option-id={option.id} disabled={!enabled||choice.status!=="open"} onClick={()=>submit(option.id)}>{option.label}</button><details><summary>Hint</summary><p>{option.hint||"No hint entered."}</p></details></div>)}</article>;
}
export function CorrectionActions({game,correction,userId,student,pending,approve}:{game:DiscussionGame;correction:Correction;userId:string;student:boolean;pending:boolean;approve():void}) {
  const needsApproval=student&&correction.status==="pending"&&correction.requiredApprovals.includes(userId)&&!correction.approvals.includes(userId);
  return <article className="mp-correction-card" data-correction-id={correction.id}><strong>Correction by {userName(game,correction.requestedBy)}</strong><p>Status: {correction.status}; approvals {correction.approvals.length}/{correction.requiredApprovals.length}</p><p>Hint penalty: {correction.hintPenalty}; score: {correction.scoreAwarded}</p>{needsApproval&&<button type="button" data-approve-id={correction.id} disabled={pending} onClick={approve}>Approve</button>}</article>;
}
export function CorrectionsPanel() {
  const {game:raw,user,activeTab}=useSession();const game=raw as DiscussionGame,mutation=usePhaseMutation(),[hint,setHint]=useState(false);
  const student=user!.role==="student",canAct=student&&game.currentTurnUserId===user!.id;
  async function submit(choiceId:string,optionId:string){if(await mutation.run("corrections",{choiceId,optionId,hintUsed:hint}))setHint(false);}
  return <section id="reactCorrectionsPanel" className="mp-panel" data-native-corrections="true" hidden={game.phase!=="corrections"||activeTab!=="corrections"}><h3>Corrections</h3><label className="mp-check"><input id="mpHintToggle" type="checkbox" checked={hint} disabled={mutation.pending} onChange={event=>setHint(event.target.checked)}/>Use hint for selected correction</label><div id="mpCorrectionList" className="mp-stack">{game.correctionChoices?.length?game.correctionChoices.map(choice=><CorrectionCard key={choice.id} choice={choice} enabled={canAct&&!mutation.pending} submit={option=>void submit(choice.id,option)}/>):<p>No correction choices.</p>}{(game.corrections||[]).map(correction=><CorrectionActions key={correction.id} game={game} correction={correction} userId={user!.id} student={student} pending={mutation.pending} approve={()=>void mutation.run(`corrections/${encodeURIComponent(correction.id)}/approve`,{})}/>)}</div>{mutation.pending&&<p role="status">Updating corrections…</p>}{mutation.error&&<p role="alert" className="status-line error">{mutation.error}</p>}</section>;
}
