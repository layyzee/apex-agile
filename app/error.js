"use client";
// Recovery boundary: a render crash must never strand the user on a
// dead "Something went wrong" screen with no way back.
export default function Error({ error, reset }) {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ maxWidth: 440, textAlign: "center" }}>
        <h1 style={{ fontSize: 22, fontWeight: 650 }}>Something went wrong</h1>
        <p style={{ marginTop: 8, color: "var(--dim)" }}>
          Apex hit a snag rendering this view. Your work is saved on the
          server — try again, or reload to return to the board.
        </p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 18 }}>
          <button type="button" onClick={() => reset()}
            style={{ padding: "9px 18px", borderRadius: 999, border: "1px solid transparent", background: "var(--accent)", color: "var(--on-accent)", fontWeight: 600, cursor: "pointer" }}>
            Try again
          </button>
          <button type="button" onClick={() => { window.location.href = "/"; }}
            style={{ padding: "9px 18px", borderRadius: 999, border: "1px solid var(--border)", background: "var(--surface-solid)", color: "var(--text)", fontWeight: 600, cursor: "pointer" }}>
            Reload Apex
          </button>
        </div>
      </div>
    </main>
  );
}
