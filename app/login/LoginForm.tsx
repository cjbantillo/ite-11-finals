"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { changePassword, signIn } from "@/app/actions";
import type { Role } from "@/lib/types";
import { ID_PATTERN, homeFor } from "@/lib/routes";

function PwInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <span className="pw-row">
      <input {...props} type={show ? "text" : "password"} />
      <button type="button" className="pw-eye" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
    </span>
  );
}

type Props = { next: string | null; configured: boolean; expired: boolean; changeRole: Role | null };

export default function LoginForm({ next, configured, expired, changeRole }: Props) {
  const router = useRouter();
  // Set when the account still has its starting password: show the "choose your own" form.
  const [change, setChange] = useState<{ role: Role; oldPw: string } | null>(changeRole ? { role: changeRole, oldPw: "" } : null);
  const [msg, setMsg] = useState(expired ? "Your session ended. Please sign in again." : "");
  const [busy, setBusy] = useState(false);
  const [okMsg, setOkMsg] = useState("");
  const [askPw, setAskPw] = useState(false); // only the instructor's account needs a password

  const go = (role: Role) => {
    router.replace(homeFor(role, next));
    router.refresh();
  };

  async function onLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const u = String(f.get("username") || "").trim(), p = String(f.get("password") || "");
    if (!u) return setMsg("Enter your ID number.");
    if (!ID_PATTERN.test(u)) return setMsg("Sign in with your ID number, for example 261-00000.");
    if (askPw && !p) return setMsg("Enter your password.");
    setBusy(true); setMsg("");
    try {
      const r = await signIn(u, askPw ? p : undefined);
      if (!r.ok) {
        if ("needPassword" in r) { setAskPw(true); setMsg("This is the instructor account. Enter your password."); return; }
        return setMsg(r.error);
      }
      if (r.mustChange) { setChange({ role: r.role, oldPw: p }); setMsg(""); }
      else go(r.role);
    } catch {
      setMsg("Can't reach the exam server. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onChange(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!change) return;
    const f = new FormData(e.currentTarget);
    const oldPw = change.oldPw || String(f.get("old") || ""), p1 = String(f.get("new1") || ""), p2 = String(f.get("new2") || "");
    if (p1.length < 8) return setMsg("The new password needs at least 8 characters.");
    if (p1 !== p2) return setMsg("The two new passwords don't match.");
    setBusy(true); setMsg("");
    try {
      const r = await changePassword(oldPw, p1);
      if (!r.ok) {
        if (r.auth) { setChange(null); setMsg("Your session ended. Please sign in again."); }
        else {
          setMsg(r.error);
          if (/current password/i.test(r.error)) setChange({ ...change, oldPw: "" });
        }
        setBusy(false);
        return;
      }
      setOkMsg("Saved. Opening the exam…");
      setTimeout(() => go(change.role), 500);
    } catch {
      setMsg("Can't reach the exam server. Check your internet connection and try again.");
      setBusy(false);
    }
  }

  if (change) {
    return (
      <form key="change" id="change-card" className="card" noValidate onSubmit={onChange}>
        <h2>Choose your own password</h2>
        <p className="sub">This is your first sign-in, so replace the starting password with one only you know.</p>
        {!change.oldPw && (
          <label className="field" id="old-field"><span>Current (starting) password</span>
            <PwInput id="old-pw" name="old" autoComplete="current-password" autoFocus />
          </label>
        )}
        <label className="field"><span>New password</span>
          <PwInput id="new-pw" name="new1" autoComplete="new-password" minLength={8} autoFocus={!!change.oldPw} />
          <small>At least 8 characters.</small>
        </label>
        <label className="field"><span>Type the new password again</span>
          <input id="new-pw2" name="new2" type="password" autoComplete="new-password" />
        </label>
        <p className={"form-msg" + (okMsg ? " ok" : "")} id="change-msg" role="alert">{okMsg || msg}</p>
        <button className="btn lg" id="change-btn" type="submit" disabled={busy || !!okMsg}>Save password and continue</button>
      </form>
    );
  }

  return (
    <>
      {!configured && (
        <div id="setup" className="notice bad">
          <b>The exam server isn&apos;t connected yet.</b> Your instructor needs to add the Supabase URL and key as environment variables.
        </div>
      )}
      <form key="login" id="login-card" className="card" noValidate onSubmit={onLogin}>
        <h2>Sign in</h2>
        <p className="sub">Use your <b>ID number</b>, for example <b>261-00000</b>.</p>
        <label className="field"><span>ID number</span>
          <input id="username" name="username" placeholder="261-00000" autoComplete="username" autoCapitalize="none" spellCheck={false} required
            onChange={() => askPw && (setAskPw(false), setMsg(""))} />
        </label>
        {askPw && (
          <label className="field"><span>Password</span>
            <PwInput id="password" name="password" autoComplete="current-password" autoFocus required />
          </label>
        )}
        <p className="form-msg" id="login-msg" role="alert">{msg}</p>
        <button className="btn lg" id="login-btn" type="submit" disabled={busy || !configured}>{busy ? "Signing in…" : "Sign in"}</button>
        <p className="alt">Can&apos;t sign in? Check your ID number with your instructor.</p>
      </form>
    </>
  );
}
