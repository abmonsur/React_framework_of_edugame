import { useRef, useState } from "react";
export function useChatDraft(identity: string) {
  const key=`mosaic:chat-draft:${identity}`;
  const [text,setText]=useState(()=>{try{return sessionStorage.getItem(key)||"";}catch{return "";}});
  const current=useRef(text);
  function change(value: string){current.current=value;setText(value);try{value?sessionStorage.setItem(key,value):sessionStorage.removeItem(key);}catch{/* Draft stays in memory. */}}
  return {text,current,change};
}
