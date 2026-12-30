"use client";
import { useState } from "react";
import { authClient } from "../../lib/auth/client";

export default function LoginPage() {
  const [mode, setMode] = useState("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMsg("");
    try {
      const res = mode === "up"
        ? await authClient.signUp.email({ name: name || email.split("@")[0], email, password })
        : await authClient.signIn.email({ email, password });
      if (res?.error) { setMsg(res.error.message || "Could not sign in. Check email and password."); return; }
      const invite = new URLSearchParams(window.location.search).get("invite");
      if (invite) await fetch("/api/ws/invites/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: invite }) }).catch(() => null);
      const ws = await fetch("/api/workspace").then(r => r.json()).catch(() => null);
      if (!ws?.workspaces?.length) {
        await fetch("/api/workspace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: (name || email.split("@")[0]) + "'s workspace" }) });
      }
      window.location.href = "/";
    } catch { setMsg("Something went wrong. Try again."); }
    finally { setBusy(false); }
  }

  const input = { width: "100%", padding: "10px 12px", border: "1px solid #d4d4d8", borderRadius: 8, fontSize: 14, marginTop: 6 };
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#fafafa", fontFamily: "var(--font-sans)", padding: 16 }}>
      <form onSubmit={submit} style={{ width: "100%", maxWidth: 380, background: "#fff", border: "1px solid #e4e4e7", borderRadius: 12, padding: 28 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}><span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 9, background: "#0f766e", color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 20 }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M3 19 L12 4 L21 19" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M7.5 19 L12 11.5 L16.5 19" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.55"/></svg></span><span style={{ fontWeight: 700, fontSize: 20, letterSpacing: -0.4 }}>Apex Agile</span></div>
        <p style={{ color: "#52525b", fontSize: 14, margin: "6px 0 20px" }}>{mode === "up" ? "Create your account. Your workspace is set up on first sign-in." : "Sign in to your workspace."}</p>
        {mode === "up" && <label style={{ fontSize: 13, fontWeight: 600 }}>Name<input style={input} value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></label>}
        <label style={{ fontSize: 13, fontWeight: 600, display: "block", marginTop: 14 }}>Email<input style={input} type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
        <label style={{ fontSize: 13, fontWeight: 600, display: "block", marginTop: 14 }}>Password<input style={input} type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "up" ? "new-password" : "current-password"} /></label>
        {msg && <p style={{ color: "#b91c1c", fontSize: 13, marginTop: 14 }}>{msg}</p>}
        <button disabled={busy} style={{ width: "100%", marginTop: 20, padding: "11px 12px", border: 0, borderRadius: 8, background: "#0f766e", color: "#fff", fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
          {busy ? "Working…" : mode === "up" ? "Create account" : "Sign in"}
        </button>
        <button type="button" onClick={() => setMode(mode === "up" ? "in" : "up")} style={{ width: "100%", marginTop: 10, padding: 8, border: 0, background: "none", color: "#0f766e", fontSize: 13, cursor: "pointer" }}>
          {mode === "up" ? "Already have an account? Sign in" : "New here? Create an account"}
        </button>
        <a href="/" style={{ display: "block", textAlign: "center", marginTop: 6, color: "#71717a", fontSize: 13 }}>Continue with the demo instead</a>
      </form>
    </main>
  );
}
