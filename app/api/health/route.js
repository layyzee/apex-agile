export const dynamic = "force-dynamic";

// GET /api/health -> liveness + database reachability. Public on purpose
// (uptime checks); reveals nothing beyond ok/db status. The DB client is
// imported lazily so a missing DATABASE_URL reports db:"error" instead of
// crashing the route module.
export async function GET() {
  let db = "error";
  try {
    const { sql } = await import("../../../lib/neon");
    await sql`select 1 as ok`;
    db = "ok";
  } catch (e) {
    console.error("health db check failed", e?.code || e?.message);
  }
  const ok = db === "ok";
  return Response.json(
    { ok, service: "apex-agile", db, time: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } }
  );
}
