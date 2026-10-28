import { useEffect } from "react";
import { useSession } from "../state/session";
export function FeedbackStatus() {
  const {statusMessage,statusError}=useSession();
  return <p id="mpStatus" className={`status-line ${statusError?"error":""}`} role="status">{statusMessage}</p>;
}
export function FeedbackToast() {
  const {toastMessage,toastSequence,feedback}=useSession();
  useEffect(()=>{if(!toastMessage)return;const timer=setTimeout(()=>feedback("toast",""),12000);return()=>clearTimeout(timer);},[toastMessage,toastSequence]);
  return <div id="mpToast" className="mp-toast" role="status" hidden={!toastMessage}><p id="mpToastMessage">{toastMessage}</p><button id="mpToastClose" type="button" className="secondary" onClick={()=>feedback("toast","")}>Dismiss</button></div>;
}
