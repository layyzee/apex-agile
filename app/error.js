"use client";
// Recovery boundary: a render crash must never strand the user on a
// dead "Something went wrong" screen with no way back.
export default function Error({ error, reset }) {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ maxWidth: 440, textAlign: "center" }}>
        <h1 style={{ fontSize: 22, fontWeight: 650 }}>Something went wrong</h1>
        <p style={{ marginTop: 8, opacity: 0.75 }}>
          Apex hit a snag rendering this view. Your work is saved on the
          server — try again, or reload to return to the board.
        </p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 18 }}>
          <button type="button" onClick={() => reset()}
            style={{ padding: "9px 18px", borderRadius: 999, background: "#5E6AD2", color: "#fff", fontWeight: 600 }}>
            Try again
          </button>
          <button type="button" onClick={() => { window.location.href = "/"; }}
            style={{ padding: "9px 18px", borderRadius: 999, border: "1px solid #ccc", fontWeight: 600 }}>
            Reload Apex
          </button>
        </div>
      </div>
    </main>
  );
}
