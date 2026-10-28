import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useSession } from "../state/session";
import { PHASE_LABELS } from "../components/workspace-model";
import { usePhaseMutation } from "./usePhaseMutation";
import { useChatDraft } from "./useChatDraft";
import { chatAllowed,userName } from "./model";
import type { DiscussionGame,Message } from "./types";
export function ChatMessage({game,message,teacher,pending,remove}:{game:DiscussionGame;message:Message;teacher:boolean;pending:boolean;remove():void}) {
  const author=game.players.find(player=>player.id===message.userId);
  return <div className="mp-chat-message" data-message-id={message.id}><div className="mp-chat-message-meta"><strong>{userName(game,message.userId)}{author?.role==="teacher"&&<> <small className="mp-role-badge">teacher</small></>}</strong><small><time dateTime={message.createdAt} title={message.createdAt}>{new Date(message.createdAt).toLocaleTimeString()}</time></small>{teacher&&<button type="button" className="mp-chat-delete-button" data-chat-delete-id={message.id} aria-label={`Delete chat from ${userName(game,message.userId)}`} title="Delete chat" disabled={pending} onClick={remove}>x</button>}</div><span>{message.message}</span></div>;
}
export function ChatComposer({text,change,pending,send}:{text:string;change(value:string):void;pending:boolean;send():void}) {
  return <form id="mpChatForm" className="mp-chat-form" onSubmit={event=>{event.preventDefault();send();}}><input name="message" aria-label="Message" placeholder="Message" maxLength={1000} value={text} onChange={event=>change(event.target.value)}/><button id="mpChatSendButton" type="submit" disabled={pending||!text.trim()}>{pending?"Sending…":"Send"}</button></form>;
}
export function ChatPanel() {
  const {game:raw,user,token}=useSession();const game=raw as DiscussionGame;const {pathname}=useLocation();
  const identity=`${user!.id}:${game.id}`,draft=useChatDraft(identity),mutation=usePhaseMutation();
  const [collapsed,setCollapsed]=useState(false);const log=useRef<HTMLDivElement>(null),nearBottom=useRef(true);
  const show=chatAllowed(game.phase)&&pathname===`/games/${encodeURIComponent(game.id)}`;
  const messages=[...new Map((game.chat||[]).map(message=>[message.id,message])).values()];
  useLayoutEffect(()=>{
    document.body.classList.toggle("mp-chat-docked",show);document.body.classList.toggle("mp-chat-collapsed",show&&collapsed);
    return()=>{document.body.classList.remove("mp-chat-docked","mp-chat-collapsed");};
  },[show,collapsed,token]);
  useLayoutEffect(()=>{if(show&&!collapsed&&log.current&&nearBottom.current)log.current.scrollTop=log.current.scrollHeight;},[game.chat,show,collapsed]);
  async function send(){const sent=draft.current.current;if(!sent.trim())return;if(await mutation.run("chat",{message:sent})&&draft.current.current===sent)draft.change("");}
  return <section id="mpChatPanel" className="mp-panel" data-native-chat="true" hidden={!show}><div className="mp-chat-heading"><h3>Discussion</h3><button id="mpChatToggleButton" className="secondary icon-button mp-chat-toggle" type="button" aria-controls="mpChatBody" aria-expanded={!collapsed} aria-label={collapsed?"Open discussion":"Close discussion"} title={collapsed?"Open discussion to view and send messages":"Close discussion panel"} onClick={()=>setCollapsed(!collapsed)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M21 12a9 9 0 0 1-9 9c-1.6 0-3.1-.4-4.4-1.1L3 21l1.1-4.6A9 9 0 1 1 21 12Z"/><circle cx="8" cy="11" r=".75" fill="currentColor" stroke="none"/><circle cx="12" cy="11" r=".75" fill="currentColor" stroke="none"/><circle cx="16" cy="11" r=".75" fill="currentColor" stroke="none"/></svg></button></div><div id="mpChatBody" className="mp-chat-body" hidden={collapsed}><div id="mpChatLog" className="mp-chat-log" ref={log} onScroll={event=>{const el=event.currentTarget;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<40;}}>{messages.length?messages.map((message,index)=><Fragment key={message.id}>{message.phase!==messages[index-1]?.phase&&<div className="mp-chat-divider"><span>{PHASE_LABELS[message.phase]||message.phase}</span></div>}<ChatMessage game={game} message={message} teacher={user!.role==="teacher"} pending={mutation.pending} remove={()=>void mutation.run(`chat/${encodeURIComponent(message.id)}`,undefined,"DELETE")}/></Fragment>):<p>No messages yet.</p>}</div><ChatComposer text={draft.text} change={draft.change} pending={mutation.pending} send={()=>void send()}/>{mutation.error&&<p className="status-line error" role="alert">{mutation.error} Delivery may be uncertain after a network error; check history before sending again.</p>}</div></section>;
}
