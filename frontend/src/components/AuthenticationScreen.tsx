import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useSession } from "../state/session";
import { useAction } from "../hooks/useAction";
import { SampleLogin } from "./ScreenFeedback";

export function AuthenticationScreen() {
  const { login, register, user, restored } = useSession();
  const [mode, setMode] = useState<"login" | "register" | null>(null);
  const action = useAction(); const dialog = useRef<HTMLDialogElement>(null); const opener = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!mode || !element) return;
    element.showModal();
    return () => {
      element.close();
      if (opener.current?.isConnected) opener.current.focus();
    };
  }, [mode]);
  useEffect(() => { if (user) setMode(null); }, [user]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const credentials = { username: String(data.get("username") || "").trim(), password: String(data.get("password") || "") };
    void action.run(async () => {
      if (mode === "register") await register({ ...credentials, role: data.get("role") === "teacher" ? "teacher" : "student" });
      else await login(credentials);
      setMode(null);
    });
  }
  if (user) return null;
  return <>
    <div id="mpAuthView" className="mp-landing">
      <div className="mp-auth-welcome"><p className="mp-auth-eyebrow">MOSAIC GAME</p><h1>Welcome to MOSAIC</h1><p>Build, connect, and explore stories through collaborative learning.</p></div>
      <div className="mp-landing-actions"><button id="mpShowLoginButton" disabled={!restored} onClick={event => { opener.current = event.currentTarget; setMode("login"); }}>Log in</button><button id="mpShowRegisterButton" className="secondary" disabled={!restored} onClick={event => { opener.current = event.currentTarget; setMode("register"); }}>Register</button></div><SampleLogin />
    </div>
    {mode && <dialog ref={dialog} id={mode === "login" ? "mpLoginDialog" : "mpRegisterDialog"} className="mp-auth-dialog" aria-labelledby="mpAuthDialogTitle" onCancel={event => { event.preventDefault(); if (!action.pending) setMode(null); }}>
      <form id={mode === "login" ? "mpLoginForm" : "mpRegisterForm"} className="mp-form" onSubmit={submit}>
        <h3 id="mpAuthDialogTitle">{mode === "login" ? "Login" : "Register"}</h3>
        <label><span>Username</span><input name="username" autoComplete="username" minLength={2} maxLength={50} required autoFocus /></label>
        <label><span>Password</span><input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "register" ? 8 : undefined} maxLength={200} required /></label>
        {mode === "register" ? <label><span>Role</span><select name="role"><option value="student">Student</option><option value="teacher">Teacher</option></select></label> : <SampleLogin dialog />}
        <p id={mode === "login" ? "mpLoginDialogStatus" : "mpRegisterDialogStatus"} className="status-line error" role="status">{action.error}</p>
        <div className="mp-dialog-actions"><button id={mode === "login" ? "mpLoginCancelButton" : "mpRegisterCancelButton"} type="button" className="secondary" disabled={action.pending} onClick={() => setMode(null)}>Cancel</button><button type="submit" disabled={action.pending}>{action.pending ? "Please wait…" : mode === "login" ? "Login" : "Create account"}</button></div>
      </form>
    </dialog>}
  </>;
}
