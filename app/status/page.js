"use client";

// Public status / health page. Self-contained: inline styles + CSS vars
// from globals.css only. It really fetches /api/health in the browser and
// reports whatever it finds — including "endpoint not responding" —
// instead of painting a permanent green tick. No third-party uptime
// monitor or SLA exists today, and the page says so.

import { useCallback, useEffect, useState } from "react";

const CSS = `
.pub-wrap{max-width:1120px;margin:0 auto;padding:20px 20px 72px}
.pub-nav{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;border:1px solid var(--border);border-radius:999px;background:var(--surface);backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);position:sticky;top:10px;z-index:20}
.pub-brand{display:inline-flex;align-items:center;gap:8px;font-weight:700;letter-spacing:-.02em;color:var(--text);text-decoration:none;padding:4px 8px}
.pub-dot{width:22px;height:22px;border-radius:999px;background:var(--accent);color:var(--on-accent);display:grid;place-items:center;font-size:12px;font-weight:800}
.pub-links{display:flex;flex-wrap:wrap;gap:4px;margin-left:auto}
.pub-links a{color:var(--dim);text-decoration:none;font-size:14px;font-weight:550;padding:7px 12px;border-radius:999px}
.pub-links a:hover{color:var(--text);background:var(--surface-solid)}
.pub-links a[aria-current="page"]{color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,var(--surface-solid));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 28%,transparent)}
.pub-hero{padding:48px 8px 8px;max-width:780px}
.pub-eyebrow{display:inline-flex;padding:4px 12px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 35%,transparent);color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--surface-solid));font-size:12px;font-weight:650}
.pub-h1{font-size:clamp(32px,5vw,48px);line-height:1.1;letter-spacing:-.03em;margin:16px 0 12px;font-weight:700}
.pub-sub{color:var(--dim);font-size:16.5px;line-height:1.65;margin:0}
.pub-card{border:1px solid var(--border);border-radius:18px;background:var(--surface-solid);padding:24px 26px;margin-top:20px;max-width:820px}
.pub-card h2{font-size:20px;letter-spacing:-.01em;margin:0 0 8px}
.pub-card p,.pub-card li{color:var(--dim);line-height:1.7;font-size:15px}
.pub-card p{margin:0 0 12px}
.pub-card p:last-child{margin-bottom:0}
.pub-card ul{margin:0 0 12px;padding-left:22px;display:grid;gap:6px}
.pub-card strong{color:var(--text)}
.pub-card a{color:var(--accent)}
.pub-status{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.pub-beacon{width:14px;height:14px;border-radius:999px;flex:0 0 14px;background:var(--dim)}
.pub-beacon-ok{background:var(--ok);box-shadow:0 0 0 5px color-mix(in srgb,var(--ok) 18%,transparent)}
.pub-beacon-bad{background:var(--danger);box-shadow:0 0 0 5px color-mix(in srgb,var(--danger) 16%,transparent)}
.pub-beacon-warn{background:var(--warn);box-shadow:0 0 0 5px color-mix(in srgb,var(--warn) 18%,transparent)}
.pub-status-text{font-size:19px;font-weight:700;letter-spacing:-.01em}
.pub-meta{color:var(--dim);font-size:13.5px;line-height:1.6}
.pub-btn{display:inline-flex;align-items:center;min-height:38px;padding:8px 16px;border-radius:999px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:14px;font-weight:650;cursor:pointer;text-decoration:none}
.pub-btn:hover{border-color:color-mix(in srgb,var(--accent) 50%,transparent)}
.pub-btn-primary{background:var(--accent);color:var(--on-accent);border-color:transparent}
.pub-btn:disabled{opacity:.55;cursor:wait}
.pub-rows{display:grid;gap:0;margin-top:14px}
.pub-row{display:flex;flex-wrap:wrap;gap:6px 16px;justify-content:space-between;padding:12px 2px;border-bottom:1px solid var(--border);font-size:14.5px}
.pub-row:last-child{border-bottom:0}
.pub-row span:first-child{color:var(--text);font-weight:600}
.pub-row span:last-child{color:var(--dim);text-align:right}
.pub-pre{overflow-x:auto;border:1px solid var(--border);border-radius:12px;padding:14px 16px;font-family:var(--font-mono,ui-monospace,monospace);font-size:12.5px;line-height:1.6;color:var(--dim);background:var(--bg);white-space:pre-wrap;word-break:break-word}
.pub-foot{margin-top:56px;padding-top:22px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:10px 22px;color:var(--dim);font-size:13.5px}
.pub-foot a{color:var(--dim);text-decoration:none}
.pub-foot a:hover{color:var(--accent)}
`;

const NAV = [
  ["/pricing", "Pricing"],
  ["/docs", "Docs"],
  ["/status", "Status"],
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
];

export default function StatusPage() {
  // state: checking | ok | degraded | down
  const [state, setState] = useState("checking");
  const [detail, setDetail] = useState("");
  const [payload, setPayload] = useState(null);
  const [checkedAt, setCheckedAt] = useState(null);
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    setBusy(true);
    setState("checking");
    const started = Date.now();
    try {
      const res = await fetch("/api/health", {
        headers: { accept: "application/json" },
        cache: "no-store",
      });
      const ms = Date.now() - started;
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      setPayload(json ?? (text ? text.slice(0, 600) : null));
      setCheckedAt(new Date());
      if (res.ok) {
        const s = String(json?.status ?? json?.ok ?? "").toLowerCase();
        if (s === "degraded" || s === "warn" || s === "warning") {
          setState("degraded");
          setDetail(`Health endpoint responded in ${ms} ms and reports a degraded state.`);
        } else {
          setState("ok");
          setDetail(`Health endpoint responded OK in ${ms} ms.`);
        }
      } else {
        setState("down");
        setDetail(
          `Health endpoint returned HTTP ${res.status} in ${ms} ms. ` +
            (res.status === 404
              ? "That can mean the endpoint is not deployed in this environment yet — treat overall health as unconfirmed, not green."
              : "The app or one of its dependencies may be having trouble.")
        );
      }
    } catch (err) {
      setPayload(null);
      setCheckedAt(new Date());
      setState("down");
      setDetail(
        "Could not reach /api/health from your browser. Check your connection, then try again — if it persists, the app may be down."
      );
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Status — Apex Agile";
    check();
  }, [check]);

  const beacon =
    state === "ok"
      ? "pub-beacon pub-beacon-ok"
      : state === "degraded"
        ? "pub-beacon pub-beacon-warn"
        : state === "down"
          ? "pub-beacon pub-beacon-bad"
          : "pub-beacon";
  const headline =
    state === "ok"
      ? "Apex looks healthy"
      : state === "degraded"
        ? "Apex is degraded"
        : state === "down"
          ? "Health check is not passing"
          : "Checking health…";

  return (
    <main className="pub-wrap">
      <style>{CSS}</style>
      <nav className="pub-nav" aria-label="Public pages">
        <a className="pub-brand" href="/">
          <span className="pub-dot" aria-hidden="true">A</span> Apex Agile
        </a>
        <div className="pub-links">
          {NAV.map(([href, label]) => (
            <a key={href} href={href} aria-current={href === "/status" ? "page" : undefined}>
              {label}
            </a>
          ))}
          <a href="/">Open app</a>
        </div>
      </nav>

      <header className="pub-hero">
        <span className="pub-eyebrow">Status &amp; health</span>
        <h1 className="pub-h1">Is Apex up? Check, don’t guess.</h1>
        <p className="pub-sub">
          This page asks the live <a href="/api/health">/api/health</a> endpoint from your browser
          and shows exactly what comes back. No permanent green tick, no invented uptime percentage.
        </p>
      </header>

      <section className="pub-card" aria-live="polite">
        <div className="pub-status">
          <span className={beacon} aria-hidden="true" />
          <span className="pub-status-text">{headline}</span>
        </div>
        <p style={{ marginTop: 12 }}>{detail || "Contacting /api/health…"}</p>
        <p className="pub-meta">
          {checkedAt
            ? `Last checked ${checkedAt.toLocaleString()} (your device time). `
            : ""}
          Endpoint: <a href="/api/health">/api/health</a>
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
          <button type="button" className="pub-btn pub-btn-primary" onClick={check} disabled={busy}>
            {busy ? "Checking…" : "Check again"}
          </button>
          <a className="pub-btn" href="/api/health">
            Open raw health JSON
          </a>
          <a className="pub-btn" href="/">
            Open the app
          </a>
        </div>
        {payload !== null && payload !== undefined ? (
          <>
            <h2 style={{ marginTop: 22, fontSize: 16 }}>What the endpoint returned</h2>
            <div className="pub-pre">
              {typeof payload === "string" ? payload : JSON.stringify(payload, null, 2)}
            </div>
          </>
        ) : null}
      </section>

      <section className="pub-card">
        <h2>What runs Apex today</h2>
        <div className="pub-rows">
          <div className="pub-row">
            <span>Web app</span>
            <span>Next.js on Vercel (free tier)</span>
          </div>
          <div className="pub-row">
            <span>Workspace data</span>
            <span>Neon Postgres (free tier)</span>
          </div>
          <div className="pub-row">
            <span>Sign-in</span>
            <span>Neon Auth</span>
          </div>
          <div className="pub-row">
            <span>Payments</span>
            <span>Mock only — Razorpay / Stripe demo in Settings, nothing to charge</span>
          </div>
          <div className="pub-row">
            <span>Uptime monitor &amp; SLA</span>
            <span>None yet — no third-party monitor, no SLA, no incident-history page</span>
          </div>
        </div>
        <p style={{ marginTop: 14 }}>
          Because there is no external monitor yet, this page is a live probe, not a historical
          record. If the health endpoint is missing or failing, the page says so — that is the
          point of it.
        </p>
      </section>

      <section className="pub-card">
        <h2>If Apex looks down</h2>
        <ol style={{ margin: "0 0 12px", paddingLeft: 22, display: "grid", gap: 6 }}>
          <li style={{ color: "var(--dim)", lineHeight: 1.7, fontSize: 15 }}>
            <strong>Check again</strong> above, and try the app itself — a single failed probe can
            be your network.
          </li>
          <li style={{ color: "var(--dim)", lineHeight: 1.7, fontSize: 15 }}>
            Signed-out demo work is browser-local, so a server outage does not erase it; signed-in
            data lives server-side and is not deleted by a temporary outage.
          </li>
          <li style={{ color: "var(--dim)", lineHeight: 1.7, fontSize: 15 }}>
            Still broken? Email{" "}
            <a href="mailto:balajinia@gmail.com">balajinia@gmail.com</a> with your workspace name,
            the time (IST helps), what you clicked and a screenshot. Support is best-effort — no
            24×7 desk today.
          </li>
        </ol>
        <h2 style={{ marginTop: 22 }}>Backups &amp; export, briefly</h2>
        <p>
          Signed-in data is stored in Neon Postgres, not only in your browser, but Apex has no paid
          backup SLA. Self-serve JSON/CSV export is live in Settings → Data for write roles
          (viewer/client guests are read-only). Keep exported files somewhere you control, and see
          <a href="/docs"> docs → Import, export &amp; backups</a>.
        </p>
      </section>

      <footer className="pub-foot">
        <span>Apex Agile — built in India, runs on ₹0 free tiers today.</span>
        <a href="/pricing">Pricing</a>
        <a href="/docs">Docs</a>
        <a href="/status">Status</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="mailto:balajinia@gmail.com">balajinia@gmail.com</a>
      </footer>
    </main>
  );
}
