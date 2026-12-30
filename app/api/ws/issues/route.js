import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { fireAutomation } from "../../../../lib/suite";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const workspaceId = new URL(req.url).searchParams.get("workspace_id");
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  const rows = await sql`
    select id, key, title, description, type, status, priority, points, blocked, labels, sprint_id, created_at, updated_at
    from issues where workspace_id = ${workspaceId} order by created_at desc limit 200`;
  return Response.json({ issues: rows });
}

export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const workspaceId = String(body.workspace_id || "");
  const title = String(body.title || "").trim().slice(0, 200);
  if (!workspaceId || !title) return Response.json({ error: "workspace_id_and_title_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role || role === "viewer") return Response.json({ error: "forbidden" }, { status: 403 });
  const projects = await sql`select id, key from projects where workspace_id = ${workspaceId} order by created_at limit 1`;
  if (!projects[0]) return Response.json({ error: "no_project" }, { status: 400 });
  const type = ["story", "bug", "task"].includes(body.type) ? body.type : "story";
  const priority = ["critical", "high", "medium", "low"].includes(body.priority) ? body.priority : "medium";
  const status = ["todo", "in_progress", "in_review", "done"].includes(body.status) ? body.status : "todo";
  const points = Number.isFinite(body.points) ? Math.max(0, Math.min(100, Math.round(body.points))) : null;
  const description = body.description ? String(body.description).slice(0, 5000) : null;
  // Key is max(existing suffix, 1000) + 1. Retry on the unique
  // (workspace_id, key) constraint so a concurrent create (or a stale
  // max read) can never surface as a failed create. The id and defaults
  // come from the table, exactly like seed/import inserts.
  let lastError = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const maxes = await sql`select coalesce(max((regexp_match(key, '-(\\d+)$'))[1]::int), 1000) as n from issues where workspace_id = ${workspaceId}`;
      const key = `${projects[0].key}-${Math.max(1000, Number(maxes[0].n) || 1000) + 1 + attempt}`;
      const rows = await sql`
        insert into issues (workspace_id, project_id, key, title, description, type, status, priority, points, blocked, reporter_user_id, assignee_user_id)
        values (${workspaceId}, ${projects[0].id}, ${key}, ${title}, ${description}, ${type}, ${status}, ${priority}, ${points}, false, ${user.id}, ${user.id})
        returning id, key, title, description, type, status, priority, points, blocked, sprint_id, created_at, updated_at`;
      try {
        await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id)
                  values (${workspaceId}, ${user.id}, 'created', 'issue', ${rows[0].id})`;
      } catch { /* issue exists; audit is best-effort */ }
      const automation = await fireAutomation(workspaceId, "issue_created", rows[0]);
      return Response.json({ issue: rows[0], automation }, { status: 201 });
    } catch (e) {
      lastError = e;
      if (e?.code !== "23505") break; // only unique-key collisions retry
    }
  }
  console.error("issue create failed", lastError?.code, lastError?.message);
  return Response.json(
    { error: "create_failed", detail: `${lastError?.code || "error"}: ${String(lastError?.message || "unknown").slice(0, 200)}` },
    { status: 500 }
  );
}
