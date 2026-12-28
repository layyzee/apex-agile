import { sql } from "../../../lib/neon";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await sql`select 1 as ok`;
    return Response.json({ ok: rows[0]?.ok === 1, db: "neon" });
  } catch (err) {
    return Response.json({ ok: false, error: "db_unreachable" }, { status: 503 });
  }
}
