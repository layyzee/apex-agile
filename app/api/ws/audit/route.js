import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
export const dynamic = "force-dynamic";

// GET /api/ws/audit?workspace_id=&limit=&action=&before=
// Workspace audit trail, newest first. Any member may read (viewer/guest
// included — it is a read); non-members get 403. `before` is an ISO
// timestamp cursor for paging older entries. Limit clamps to 1..200.
export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const u = new URL(req.url);
  const workspaceId = u.searchParams.get("workspace_id") || "";
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  const limit = Math.max(1, Math.min(200, Number(u.searchParams.get("limit")) || 50));
  const action = String(u.searchParams.get("action") || "").slice(0, 60) || null;
  const beforeRaw = u.searchParams.get("before") || "";
  const before = beforeRaw && !Number.isNaN(Date.parse(beforeRaw)) ? new Date(beforeRaw).toISOString() : null;

  const rows = await sql`
    select id, actor_user_id, action, entity, entity_id, detail, created_at
    from audit_log
    where workspace_id = ${workspaceId}
      and (${action}::text is null or action = ${action})
      and (${before}::timestamptz is null or created_at < ${before}::timestamptz)
    order by created_at desc, id desc
    limit ${limit}`;
  return Response.json({
    entries: rows,
    next_before: rows.length === limit ? rows[rows.length - 1].created_at : null,
  }, { headers: { "cache-control": "private, no-store" } });
}
