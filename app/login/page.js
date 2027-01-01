"use client";
import { useEffect, useState } from "react";
import {
  requestPasswordReset,
  resetPassword,
  signInDemo,
  signInOrUp,
} from "../../lib/auth/flow";
import { DEMO_EMAIL, DEMO_PASSWORD } from "../../lib/auth/shared";
import { ISSUE_KEY_RE, issueParamFromUrl, postSignInUrl, stashIssueLink } from "../../lib/issue-link";

// Same shared auth flow as the landing page (lib/auth/flow.js): normalised
// email, plain-language errors, verified session + workspace, demo login,
// forgot/reset password. The two surfaces must never diverge again.
export default function LoginPage() {
  const [mode, setMode] = useState("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [msg, setMsg] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [offlineHref, setOfflineHref] = useState("/");

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (token) setResetToken(token);
    stashIssueLink();
    const k = issueParamFromUrl();
    if (k && ISSUE_KEY_RE.test(k)) setOfflineHref(`/?issue=${encodeURIComponent(k.toUpperCase())}`);
  }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    setNotice("");
    if (resetToken) {
      const result = await resetPassword(resetToken, password);
      if (result?.error) setMsg(result.error);
      if (result?.notice) {
        setNotice(result.notice);
        setResetToken("");
        setPassword("");
        window.history.replaceState(null, "", "/login");
      }
      setBusy(false);
      return;
    }
    const invite = new URLSearchParams(window.location.search).get("invite");
    const result = await signInOrUp({ mode, name, email, password, invite });
    if (result?.error) {
      if (result.alreadyExists) { setMode("in"); setNotice(result.error); }
      else setMsg(result.error);
      setBusy(false);
      return;
    }
    window.location.href = postSignInUrl();
  }

  async function demoLogin() {
    setBusy(true);
    setMsg("");
    setNotice("");
    const result = await signInDemo();
    if (result?.error) {
      setMsg(result.error);
      setBusy(false);
      return;
    }
    window.location.href = postSignInUrl();
  }

  async function forgot() {
    setBusy(true);
    setMsg("");
    setNotice("");
    const result = await requestPasswordReset(email);
    if (result?.error) setMsg(result.error);
    if (result?.notice) setNotice(result.notice);
    setBusy(false);
  }

  const input = { width: "100%", padding: "10px 14px", border: "1px solid var(--border)", borderRadius: 999, fontSize: 16, marginTop: 6, boxSizing: "border-box", background: "var(--surface-solid)", color: "var(--text)" };
  const pill = { borderRadius: 999, fontWeight: 650, fontSize: 14, cursor: busy ? "wait" : "pointer" };
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "var(--bg)", color: "var(--text)", fontFamily: "var(--font-sans)", padding: 16 }}>
      <form onSubmit={submit} className="glass" style={{ width: "100%", maxWidth: 400, padding: 28, boxSizing: "border-box", borderRadius: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}><span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 9, background: "var(--accent)", color: "var(--on-accent)", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 20 }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M3 19 L12 4 L21 19" stroke="var(--on-accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M7.5 19 L12 11.5 L16.5 19" stroke="var(--on-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.55"/></svg></span><span style={{ fontWeight: 700, fontSize: 20, letterSpacing: -0.4 }}>Apex Agile</span></div>
        <p style={{ color: "var(--dim)", fontSize: 14, margin: "6px 0 20px" }}>
          {resetToken
            ? "Set a new password for your account."
            : mode === "up"
              ? "Create your account. Your workspace is set up straight away — no email verification step."
              : "Sign in to your workspace."}
        </p>
        {!resetToken && mode === "up" && <label style={{ fontSize: 13, fontWeight: 600 }}>Name<input style={input} value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></label>}
        {!resetToken && <label style={{ fontSize: 13, fontWeight: 600, display: "block", marginTop: 14 }}>Email<input style={input} type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" /></label>}
        <label style={{ fontSize: 13, fontWeight: 600, display: "block", marginTop: 14 }}>
          <span style={{ display: "flex", justifyContent: "space-between" }}>
            {resetToken ? "New password" : "Password"}
            <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(v => !v)} style={{ border: 0, background: "none", color: "var(--dim)", fontSize: 12, cursor: "pointer", padding: "4px 8px", borderRadius: 999 }}>
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
          <input style={input} type={showPassword ? "text" : "password"} required minLength={8} value={password} onChange={e => setPassword(e.target.value)} autoComplete={resetToken || mode === "up" ? "new-password" : "current-password"} />
        </label>
        {(resetToken || mode === "up") && <p style={{ color: "var(--dim)", fontSize: 12, marginTop: 6 }}>At least 8 characters.</p>}
        {notice && <p role="status" style={{ color: "var(--accent)", fontSize: 13, marginTop: 14 }}>{notice}</p>}
        {msg && <p role="alert" style={{ color: "var(--danger)", fontSize: 13, marginTop: 14 }}>{msg}</p>}
        <button disabled={busy} style={{ ...pill, width: "100%", marginTop: 20, padding: "11px 12px", border: "1px solid transparent", background: "var(--accent)", color: "var(--on-accent)", opacity: busy ? 0.65 : 1 }}>
          {busy ? "Working…" : resetToken ? "Set new password" : mode === "up" ? "Create account and workspace" : "Sign in"}
        </button>
        {!resetToken && mode === "in" && (
          <button type="button" onClick={forgot} disabled={busy} style={{ width: "100%", marginTop: 10, padding: 8, border: 0, borderRadius: 999, background: "none", color: "var(--dim)", fontSize: 13, cursor: "pointer" }}>
            Forgot password?
          </button>
        )}
        {!resetToken && (
          <button type="button" onClick={() => { setMode(mode === "up" ? "in" : "up"); setMsg(""); setNotice(""); }} style={{ width: "100%", marginTop: 4, padding: 8, border: 0, borderRadius: 999, background: "none", color: "var(--accent)", fontSize: 13, cursor: "pointer" }}>
            {mode === "up" ? "Already have an account? Sign in" : "New here? Create an account"}
          </button>
        )}
        {!resetToken && (
          <div style={{ border: "1px solid var(--border)", borderRadius: 16, background: "var(--surface-solid)", padding: 14, marginTop: 14 }}>
            <p style={{ fontSize: 13, fontWeight: 600, margin: 0 }}>Try the public demo account</p>
            <p style={{ color: "var(--dim)", fontSize: 12, margin: "6px 0 0" }}>
              {DEMO_EMAIL}<br />password: {DEMO_PASSWORD}
            </p>
            <button type="button" onClick={demoLogin} disabled={busy} style={{ ...pill, width: "100%", marginTop: 10, padding: "9px 12px", border: "1px solid var(--border)", background: "var(--surface-solid)", color: "var(--text)", fontSize: 13, opacity: busy ? 0.65 : 1 }}>
              {busy ? "Working…" : "Sign in to demo workspace"}
            </button>
          </div>
        )}
        <a href={offlineHref} style={{ display: "block", textAlign: "center", marginTop: 14, color: "var(--dim)", fontSize: 13 }}>Continue with the offline demo instead</a>
        <nav aria-label="Public pages" style={{ display: "flex", justifyContent: "center", gap: 16, marginTop: 16, fontSize: 13 }}>
          <a href="/pricing" style={{ color: "var(--accent)" }}>Pricing</a>
          <a href="/docs" style={{ color: "var(--accent)" }}>Docs</a>
          <a href="/status" style={{ color: "var(--accent)" }}>Status</a>
        </nav>
      </form>
    </main>
  );
}
