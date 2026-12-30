"use client";
import { useEffect, useMemo, useRef, useState } from "react";

const TABS = [
  ["storage", "File storage"], ["github", "GitHub"], ["slack", "Slack"],
  ["backups", "Backups"], ["payments", "Payments"], ["sso", "SSO"]
];
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const fmtBytes = (n) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;
const nowLabel = () => new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) + " IST";
const seed = () => ({
  files: [
    { id: "mock-file-1", name: "sprint-16-demo-notes.pdf", size: 284000, type: "application/pdf", at: "30 Dec, 6:42 pm IST" },
    { id: "mock-file-2", name: "client-uat-screenshot.png", size: 918000, type: "image/png", at: "30 Dec, 5:18 pm IST" }
  ],
  github: { connected: false, step: 0, repo: "layyzee/apex-agile", events: [] },
  slack: { connected: false, step: 0, channel: "#apex-updates", events: [] },
  backups: { schedule: "daily", items: [{ id: "mock-backup-1", name: "apex-mock-backup-2026-12-30.json", size: 641000, at: "30 Dec, 2:00 am IST", kind: "Scheduled" }] },
  payments: { provider: "razorpay", plan: "starter", seats: 6, status: "idle", invoices: [] },
  sso: { provider: "google", domain: "northwind.example", connected: false, step: 0, enforce: false }
});
function MockBadge({ children = "Mock" }) {
  return <span className="mock-badge" title="Interactive demo only. No real account, key, file, charge, or external service is used.">{children}</span>;
}
function downloadText(name, text, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export default function MockSetupLab({ workspaceId, workspaceName, isAdmin, setToast }) {
  const [tab, setTab] = useState("storage");
  const [data, setData] = useState(seed);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(0);
  const [confirm, setConfirm] = useState("");
  const timers = useRef([]);
  const key = `apex-mock-lab-v1-${workspaceId || "demo"}`;

  useEffect(() => {
    try { const raw = localStorage.getItem(key); if (raw) setData({ ...seed(), ...JSON.parse(raw) }); } catch { /* fresh mock */ }
  }, [key]);
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* browser storage full/blocked */ } }, [key, data]);
  useEffect(() => () => timers.current.forEach(clearInterval), []);

  const patch = (section, value) => setData((d) => ({ ...d, [section]: typeof value === "function" ? value(d[section]) : { ...d[section], ...value } }));
  const run = (label, done, ms = 1100) => {
    if (busy) return;
    setBusy(label); setProgress(4);
    const started = Date.now();
    const timer = setInterval(() => {
      const pct = Math.min(96, Math.round(((Date.now() - started) / ms) * 100));
      setProgress(pct);
      if (pct >= 96) {
        clearInterval(timer); setProgress(100);
        setTimeout(() => { setBusy(""); setProgress(0); done(); }, 160);
      }
    }, 70);
    timers.current.push(timer);
  };
  const guard = () => {
    if (isAdmin) return true;
    setToast("Mock setup is admin-only in this preview. Nothing changed.");
    return false;
  };
  const used = useMemo(() => data.files.reduce((a, f) => a + f.size, 0), [data.files]);
  const quota = 100 * 1048576;

  const upload = (list) => {
    if (!guard() || !list?.length) return;
    const files = [...list];
    const tooBig = files.find((f) => f.size > 10 * 1048576);
    if (tooBig) { setToast(`Mock upload rejected: “${tooBig.name}” is over the 10 MB demo limit.`); return; }
    if (used + files.reduce((a, f) => a + f.size, 0) > quota) { setToast("Mock storage quota would be exceeded. Delete a mock file first."); return; }
    run(`Uploading ${files.length} mock file${files.length === 1 ? "" : "s"}`, () => {
      patch("files", (old) => [...files.map((f, i) => ({ id: `mock-file-${Date.now()}-${i}`, name: f.name, size: f.size, type: f.type || "application/octet-stream", at: nowLabel() })), ...old]);
      setToast("Mock upload complete. Metadata saved in this browser; file contents were not uploaded anywhere.");
    }, 1300);
  };

  const connect = (kind) => {
    if (!guard()) return;
    const current = data[kind];
    if (current.step === 0) { patch(kind, { step: 1 }); return; }
    run(kind === "github" ? "Authorising mock GitHub app" : "Authorising mock Slack app", () => {
      patch(kind, (old) => ({ ...old, connected: true, step: 2, events: [{ at: nowLabel(), text: kind === "github" ? `Connected to ${old.repo} (mock)` : `Connected to ${old.channel} (mock)` }, ...old.events] }));
      setToast(`${kind === "github" ? "GitHub" : "Slack"} mock connected. No real account was accessed.`);
    });
  };
  const testEvent = (kind) => {
    if (!guard()) return;
    run(kind === "github" ? "Sending mock GitHub webhook" : "Sending mock Slack message", () => {
      const text = kind === "github" ? "pull_request.opened → NW-180 moved to In review (mock)" : "Sprint 16 is 50% complete · 27/54 pts (mock)";
      patch(kind, (old) => ({ ...old, events: [{ at: nowLabel(), text }, ...old.events].slice(0, 8) }));
      setToast("Mock test event delivered inside Apex only.");
    }, 800);
  };

  const pay = () => {
    if (!guard()) return;
    const prices = { starter: 299, growth: 599, business: 999 };
    const seats = Math.max(1, Math.min(200, Number(data.payments.seats) || 1));
    const subtotal = prices[data.payments.plan] * seats;
    const gst = Math.round(subtotal * 0.18);
    run(`Opening mock ${data.payments.provider === "razorpay" ? "Razorpay" : "Stripe"} checkout`, () => {
      const invoice = {
        id: `MOCK-INV-${String(data.payments.invoices.length + 1).padStart(4, "0")}`,
        provider: data.payments.provider, plan: data.payments.plan, seats, subtotal, gst, total: subtotal + gst, at: nowLabel()
      };
      patch("payments", (old) => ({ ...old, seats, status: "paid", invoices: [invoice, ...old.invoices] }));
      setToast("Mock payment successful. No card was charged and no payment provider was contacted.");
    }, 1400);
  };

  return <section id="apex-mock-lab" className="glass p-4 mock-lab" aria-label="Mock setup lab" style={{ scrollMarginTop: 110 }}>
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="font-semibold">Setup lab</h2><MockBadge>Mock demo</MockBadge>
      <span className="pill">No keys · no signup · no charging</span>
      <button type="button" className="btn btn-sm btn-ghost ml-auto" onClick={() => { if (!guard()) return; setData(seed()); setConfirm(""); setToast("Mock setup reset in this browser."); }}>Reset mock</button>
    </div>
    <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>
      Click through how storage, GitHub, Slack, backups, payments and SSO will feel for {workspaceName || "this workspace"}.
      Everything here is an interactive mock saved only in this browser — it never connects an account, uploads a file, sends a message, restores data, or takes payment.
    </p>
    {!isAdmin && <p className="text-xs mt-2" role="note" style={{ color: "var(--warn)" }}>Admin preview only: controls are visible so you can inspect them, but actions will not change anything.</p>}

    <div className="segmented mt-4 mock-tabs" role="tablist" aria-label="Mock setup areas">
      {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id}
        className={`segmented-btn ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>{label}</button>)}
    </div>

    {busy && <div className="mock-progress mt-4" role="status" aria-live="polite">
      <div className="flex flex-wrap gap-2 text-sm"><span className="flex-1 min-w-40">{busy}… <MockBadge /></span><strong>{progress}%</strong></div>
      <div className="usage-bar mt-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={busy}><span style={{ width: `${progress}%` }} /></div>
    </div>}

    {tab === "storage" && <div className="mock-panel" role="tabpanel">
      <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">File storage</h3><MockBadge /><span className="pill">{fmtBytes(used)} / 100 MB mock quota</span></div>
      <div className="usage-bar mt-3" role="progressbar" aria-valuenow={Math.round((used / quota) * 100)} aria-valuemax={100} aria-label="Mock storage used"><span style={{ width: `${Math.min(100, (used / quota) * 100)}%` }} /></div>
      <label className="mock-drop mt-4">
        <strong>Choose files to mock-upload</strong>
        <span>Progress, quota and list are simulated. Contents stay on your device; only name, size and type are remembered here. 10 MB per file in this demo.</span>
        <input aria-label="Choose files for mock upload" type="file" multiple disabled={!!busy} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
      </label>
      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" className="btn" disabled={!!busy} onClick={() => upload([new File(["Apex mock attachment"], "apex-mock-attachment.txt", { type: "text/plain" })])}>Add sample file</button>
      </div>
      <ul className="mt-4 space-y-2">
        {data.files.map((f) => <li key={f.id} className="attach-row">
          <span className="flex-1 min-w-0"><strong className="block truncate" title={f.name}>{f.name}</strong>
            <span className="text-xs" style={{ color: "var(--dim)" }}>{fmtBytes(f.size)} · {f.type || "file"} · {f.at} · Mock</span></span>
          <button type="button" className="btn btn-sm" onClick={() => downloadText(f.name.replace(/\.[^.]+$/, "") + "-mock.txt", `Mock download for ${f.name}\nOriginal contents were never uploaded to Apex.`)}>Download mock</button>
          <button type="button" className="btn btn-sm btn-ghost" aria-label={`Delete mock file ${f.name}`} onClick={() => { if (!guard()) return; patch("files", (old) => old.filter((x) => x.id !== f.id)); setToast(`Mock file “${f.name}” deleted from this browser.`); }}>Delete</button>
        </li>)}
        {data.files.length === 0 && <li className="text-sm" style={{ color: "var(--dim)" }}>No mock files yet. Add a sample to see the flow.</li>}
      </ul>
    </div>}

    {(tab === "github" || tab === "slack") && (() => {
      const kind = tab; const item = data[kind]; const name = kind === "github" ? "GitHub" : "Slack";
      return <div className="mock-panel" role="tabpanel">
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{name} connection</h3><MockBadge />
          <span className="pill">{item.connected ? "Mock connected" : item.step === 1 ? "Mock authorisation" : "Not connected"}</span></div>
        <ol className="mock-steps mt-4" aria-label={`${name} mock connection steps`}>
          <li data-done={item.step > 0 || item.connected ? "yes" : "no"}>Choose {kind === "github" ? "repository" : "channel"}</li>
          <li data-done={item.connected ? "yes" : "no"}>Authorise mock app</li>
          <li data-done={item.events.length > 1 ? "yes" : "no"}>Send test event</li>
        </ol>
        <label className="block text-xs font-medium mt-4">{kind === "github" ? "Repository" : "Channel"}
          {kind === "github"
            ? <select aria-label="Mock GitHub repository" className="block w-full mt-1" value={item.repo} disabled={item.connected || !!busy} onChange={(e) => patch(kind, { repo: e.target.value })}>
                <option>layyzee/apex-agile</option><option>northwind/product-web</option><option>northwind/mobile-app</option></select>
            : <select aria-label="Mock Slack channel" className="block w-full mt-1" value={item.channel} disabled={item.connected || !!busy} onChange={(e) => patch(kind, { channel: e.target.value })}>
                <option>#apex-updates</option><option>#engineering</option><option>#client-northwind</option></select>}
        </label>
        {item.step === 1 && !item.connected && <div className="mock-auth mt-4" role="group" aria-label={`Mock ${name} authorisation`}>
          <strong>Mock {name} authorisation</strong>
          <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>A real setup would open {name} here and ask an admin to approve limited permissions. This demo skips the external site and stores no token.</p>
        </div>}
        <div className="flex flex-wrap gap-2 mt-4">
          {!item.connected && <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => connect(kind)}>{item.step === 0 ? `Connect ${name} (mock)` : `Authorise ${name} (mock)`}</button>}
          {item.connected && <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => testEvent(kind)}>Send test event (mock)</button>}
          {item.connected && <button type="button" className="btn" disabled={!!busy} onClick={() => { if (!guard()) return; patch(kind, (old) => ({ ...old, connected: false, step: 0, events: [{ at: nowLabel(), text: `${name} disconnected (mock)` }, ...old.events] })); setToast(`${name} mock disconnected.`); }}>Disconnect mock</button>}
          {item.step === 1 && !item.connected && <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => patch(kind, { step: 0 })}>Cancel</button>}
        </div>
        <h4 className="font-semibold mt-5">Webhook / event log <MockBadge /></h4>
        <ul className="mt-2 space-y-1.5">
          {item.events.map((e, i) => <li key={`${e.at}-${i}`} className="text-sm flex flex-wrap gap-x-2"><span className="mono text-xs" style={{ color: "var(--dim)" }}>{e.at}</span><span className="flex-1 min-w-40">{e.text}</span></li>)}
          {item.events.length === 0 && <li className="text-sm" style={{ color: "var(--dim)" }}>No mock events yet.</li>}
        </ul>
      </div>;
    })()}

    {tab === "backups" && <div className="mock-panel" role="tabpanel">
      <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">Backups &amp; restore</h3><MockBadge /><span className="pill">{data.backups.items.length} mock backups</span></div>
      <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end mt-4">
        <label className="text-xs font-medium">Schedule
          <select aria-label="Mock backup schedule" className="block w-full mt-1" value={data.backups.schedule} onChange={(e) => { if (!guard()) return; patch("backups", { schedule: e.target.value }); setToast(`Mock backup schedule set to ${e.target.value}.`); }}>
            <option value="daily">Daily · 2:00 am IST</option><option value="weekly">Weekly · Monday 2:00 am IST</option><option value="off">Off</option>
          </select></label>
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => { if (!guard()) return; run("Creating mock backup", () => {
          const item = { id: `mock-backup-${Date.now()}`, name: `apex-mock-backup-${new Date().toISOString().slice(0, 10)}-${data.backups.items.length + 1}.json`, size: 620000 + data.backups.items.length * 17000, at: nowLabel(), kind: "Manual" };
          patch("backups", (old) => ({ ...old, items: [item, ...old.items] })); setToast("Mock backup created in this browser.");
        }); }}>Back up now (mock)</button>
      </div>
      <p className="text-xs mt-2" style={{ color: "var(--dim)" }}>Restore is simulated and never overwrites workspace data. Download gives a small mock manifest, not a real database backup.</p>
      <ul className="mt-4 space-y-2">
        {data.backups.items.map((b) => <li key={b.id} className="attach-row">
          <span className="flex-1 min-w-0"><strong className="block truncate" title={b.name}>{b.name}</strong>
            <span className="text-xs" style={{ color: "var(--dim)" }}>{b.kind} · {fmtBytes(b.size)} · {b.at} · Mock</span></span>
          <button type="button" className="btn btn-sm" onClick={() => downloadText(b.name, JSON.stringify({ mock: true, backup: b, note: "Manifest only. No workspace data is included." }, null, 2), "application/json")}>Manifest</button>
          {confirm === b.id
            ? <span className="flex flex-wrap gap-2"><button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => { if (!guard()) return; run("Restoring mock backup", () => { setConfirm(""); setToast("Mock restore complete. Your real workspace was not changed."); }, 1300); }}>Confirm mock restore</button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirm("")}>Cancel</button></span>
            : <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => setConfirm(b.id)}>Restore mock</button>}
          <button type="button" className="btn btn-sm btn-ghost" aria-label={`Delete mock backup ${b.name}`} onClick={() => { if (!guard()) return; patch("backups", (old) => ({ ...old, items: old.items.filter((x) => x.id !== b.id) })); setToast("Mock backup deleted from this browser."); }}>Delete</button>
        </li>)}
        {data.backups.items.length === 0 && <li className="text-sm" style={{ color: "var(--dim)" }}>No mock backups. Create one to test restore.</li>}
      </ul>
    </div>}

    {tab === "payments" && (() => {
      const prices = { starter: 299, growth: 599, business: 999 };
      const seats = Math.max(1, Math.min(200, Number(data.payments.seats) || 1));
      const subtotal = prices[data.payments.plan] * seats; const gst = Math.round(subtotal * 0.18);
      return <div className="mock-panel" role="tabpanel">
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">Checkout &amp; GST invoice</h3><MockBadge /><span className="pill">Test mode only</span></div>
        <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>Never enter a real card here. The mock uses a prefilled test card and contacts neither Razorpay nor Stripe.</p>
        <div className="grid sm:grid-cols-3 gap-3 mt-4">
          <label className="text-xs font-medium">Provider<select aria-label="Mock payment provider" className="block w-full mt-1" value={data.payments.provider} onChange={(e) => patch("payments", { provider: e.target.value, status: "idle" })}>
            <option value="razorpay">Razorpay (mock)</option><option value="stripe">Stripe (mock)</option></select></label>
          <label className="text-xs font-medium">Plan<select aria-label="Mock payment plan" className="block w-full mt-1" value={data.payments.plan} onChange={(e) => patch("payments", { plan: e.target.value, status: "idle" })}>
            <option value="starter">Starter · ₹299/user</option><option value="growth">Growth · ₹599/user</option><option value="business">Business · ₹999/user</option></select></label>
          <label className="text-xs font-medium">Paid seats<input aria-label="Mock paid seats" className="block w-full mt-1" type="number" min="1" max="200" value={data.payments.seats}
            onChange={(e) => patch("payments", { seats: e.target.value, status: "idle" })} /></label>
        </div>
        <div className="mock-checkout mt-4">
          <div className="flex flex-wrap items-center gap-2"><strong>{data.payments.provider === "razorpay" ? "Razorpay" : "Stripe"} checkout</strong><MockBadge /></div>
          <label className="block text-xs font-medium mt-3">Test card<input aria-label="Mock test card" className="block w-full mt-1 mono" value="4111 1111 1111 1111" readOnly /></label>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <label className="text-xs font-medium">Expiry<input aria-label="Mock card expiry" className="block w-full mt-1 mono" value="12/34" readOnly /></label>
            <label className="text-xs font-medium">CVV<input aria-label="Mock card CVV" className="block w-full mt-1 mono" value="123" readOnly /></label>
          </div>
          <dl className="mock-totals mt-4">
            <div><dt>{data.payments.plan} × {seats} paid {seats === 1 ? "seat" : "seats"}</dt><dd>{inr(subtotal)}</dd></div>
            <div><dt>GST 18%</dt><dd>{inr(gst)}</dd></div>
            <div className="mock-total"><dt>Total / month</dt><dd>{inr(subtotal + gst)}</dd></div>
          </dl>
          <button type="button" className="btn btn-primary mt-4 w-full" disabled={!!busy} onClick={pay}>Pay {inr(subtotal + gst)} (mock)</button>
          {data.payments.status === "paid" && <p className="text-sm mt-3" role="status">✓ Mock payment successful. Invoice generated below; no charge was made.</p>}
        </div>
        <h4 className="font-semibold mt-5">Invoices <MockBadge /></h4>
        <ul className="mt-2 space-y-2">
          {data.payments.invoices.map((inv) => <li key={inv.id} className="attach-row">
            <span className="flex-1 min-w-0"><strong>{inv.id}</strong><span className="block text-xs" style={{ color: "var(--dim)" }}>{inv.provider} · {inv.plan} · {inv.seats} seats · {inv.at} · Mock</span></span>
            <strong>{inr(inv.total)}</strong>
            <button type="button" className="btn btn-sm" onClick={() => downloadText(`${inv.id}.txt`,
              `APEX AGILE — MOCK TAX INVOICE\n${inv.id}\nDate: ${inv.at}\nProvider: ${inv.provider} (mock)\nPlan: ${inv.plan}\nPaid seats: ${inv.seats}\nSubtotal: ${inr(inv.subtotal)}\nGST 18%: ${inr(inv.gst)}\nTotal: ${inr(inv.total)}\n\nMOCK ONLY — no payment was collected and this is not a valid tax invoice.`)}>Download</button>
          </li>)}
          {data.payments.invoices.length === 0 && <li className="text-sm" style={{ color: "var(--dim)" }}>No mock invoices yet.</li>}
        </ul>
      </div>;
    })()}

    {tab === "sso" && <div className="mock-panel" role="tabpanel">
      <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">Single sign-on</h3><MockBadge />
        <span className="pill">{data.sso.connected ? "Mock connected" : data.sso.step === 1 ? "Mock test sign-in" : "Not connected"}</span></div>
      <div className="grid sm:grid-cols-2 gap-3 mt-4">
        <label className="text-xs font-medium">Identity provider<select aria-label="Mock SSO provider" className="block w-full mt-1" value={data.sso.provider} disabled={data.sso.connected || !!busy}
          onChange={(e) => patch("sso", { provider: e.target.value })}>
          <option value="google">Google Workspace (mock)</option><option value="microsoft">Microsoft Entra ID (mock)</option><option value="saml">SAML 2.0 (mock)</option></select></label>
        <label className="text-xs font-medium">Email domain<input aria-label="Mock SSO domain" className="block w-full mt-1 mono" value={data.sso.domain} disabled={data.sso.connected || !!busy}
          onChange={(e) => patch("sso", { domain: e.target.value })} placeholder="company.example" /></label>
      </div>
      {data.sso.step === 1 && !data.sso.connected && <div className="mock-auth mt-4">
        <strong>Mock identity-provider sign-in</strong>
        <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>A real setup would redirect to {data.sso.provider === "saml" ? "your SAML provider" : data.sso.provider} and verify @{data.sso.domain || "your-domain"}. No password is requested here.</p>
      </div>}
      <div className="flex flex-wrap gap-2 mt-4">
        {!data.sso.connected && <button type="button" className="btn btn-primary" disabled={!!busy || !/^[^@\s]+\.[^@\s]+$/.test(data.sso.domain.trim())}
          title={!/^[^@\s]+\.[^@\s]+$/.test(data.sso.domain.trim()) ? "Enter a valid domain first" : undefined}
          onClick={() => {
            if (!guard()) return;
            if (data.sso.step === 0) { patch("sso", { step: 1 }); return; }
            run("Verifying mock SSO domain", () => { patch("sso", { connected: true, step: 2 }); setToast("Mock SSO connected. Real sign-in is unchanged."); });
          }}>{data.sso.step === 0 ? "Configure SSO (mock)" : "Complete mock sign-in"}</button>}
        {data.sso.connected && <button type="button" className="btn" disabled={!!busy} onClick={() => { if (!guard()) return; patch("sso", { connected: false, step: 0, enforce: false }); setToast("Mock SSO disconnected."); }}>Disconnect mock</button>}
        {data.sso.step === 1 && !data.sso.connected && <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => patch("sso", { step: 0 })}>Cancel</button>}
      </div>
      <label className="check-row mt-5 text-sm">
        <input type="checkbox" checked={data.sso.enforce} disabled={!data.sso.connected}
          onChange={(e) => { if (!guard()) return; patch("sso", { enforce: e.target.checked }); setToast(e.target.checked ? "Mock SSO enforcement on. Email/password sign-in still works in reality." : "Mock SSO enforcement off."); }} />
        <span>Require SSO for @{data.sso.domain || "domain"} <MockBadge />{!data.sso.connected && <span className="block text-xs" style={{ color: "var(--dim)" }}>Connect mock SSO first.</span>}</span>
      </label>
    </div>}
  </section>;
}
