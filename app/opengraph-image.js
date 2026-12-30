import { ImageResponse } from "next/og";
export const alt = "Apex Agile — sprint work, kept calm";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function Og() {
  return new ImageResponse(
    (<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 72, background: "#eceef2", color: "#171a21", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: "#0f766e", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 36, fontWeight: 700 }}><svg width="38" height="38" viewBox="0 0 24 24" fill="none"><path d="M3 19 L12 4 L21 19" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M7.5 19 L12 11.5 L16.5 19" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.55"/></svg></div>
        <div style={{ fontSize: 34, fontWeight: 700 }}>Apex Agile</div>
      </div>
      <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05, marginTop: 48 }}>Sprint work, kept calm.</div>
      <div style={{ fontSize: 30, color: "#68707e", marginTop: 24 }}>Board, backlog, sprints, reports and docs. Metrics derived from your issues.</div>
      <div style={{ fontSize: 22, color: "#0f766e", marginTop: 40 }}>apex-agile.vercel.app</div>
    </div>),
    size
  );
}
