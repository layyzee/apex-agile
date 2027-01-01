import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { fireAutomation } from "../../../../lib/suite";
import { canWrite } from "../../../../lib/roles";
import { recordStatusHistory } from "../../../../lib/integrations";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const workspaceId = new URL(req.url).searchParams.get("workspace_id");
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  const rows = await sql`
    select i.id, i.key, i.title, i.description, i.type, i.status, i.priority, i.points, i.blocked, i.labels, i.sprint_id, i.project_id, p.key as project_key, p.name as project_name, e.title as epic, i.created_at, i.updated_at
    from issues i join projects p on p.id=i.project_id left join epics e on e.id=i.epic_id where i.workspace_id = ${workspaceId} order by i.created_at desc limit 500`;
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
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  const wantedProject = String(body.project_id || body.project_key || "");
  const projects = wantedProject
    ? await sql`select id, key, name from projects where workspace_id = ${workspaceId} and (id::text = ${wantedProject} or key = ${wantedProject}) order by created_at limit 1`
    : await sql`select id, key, name from projects where workspace_id = ${workspaceId} order by created_at limit 1`;
  if (!projects[0]) return Response.json({ error: "no_project" }, { status: 400 });
  // Cross-tenant guard: a sprint_id from another workspace/project must
  // never attach to this issue (FK alone only proves it exists).
  let sprintId = body.sprint_id || null;
  if (sprintId) {
    const sp = await sql`select id from sprints where id = ${sprintId} and workspace_id = ${workspaceId} and project_id = ${projects[0].id} limit 1`;
    if (!sp[0]) return Response.json({ error: "invalid_sprint" }, { status: 400 });
  }
  const type = ["story", "bug", "task"].includes(body.type) ? body.type : "story";
  const priority = ["critical", "high", "medium", "low"].includes(body.priority) ? body.priority : "medium";
  const status = /^[a-z][a-z0-9_]{0,39}$/.test(body.status||"") ? body.status : "todo";
  const points = Number.isFinite(body.points) ? Math.max(0, Math.min(100, Math.round(body.points))) : null;
  const description = body.description ? String(body.description).slice(0, 5000) : null;
  // Key is max(existing suffix, 1000) + 1. Retry on the unique
  // (workspace_id, key) constraint so a concurrent create (or a stale
  // max read) can never surface as a failed create. The id and defaults
  // come from the table, exactly like seed/import inserts.
  let lastError = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const maxes = await sql`select coalesce(max((regexp_match(key, '-(\\d+)$'))[1]::int), 100) as n from issues where workspace_id = ${workspaceId} and project_id = ${projects[0].id}`;
      const key = `${projects[0].key}-${Math.max(100, Number(maxes[0].n) || 100) + 1 + attempt}`;
      const rows = await sql`
        insert into issues (workspace_id, project_id, sprint_id, key, title, description, type, status, priority, points, blocked, labels, reporter_user_id, assignee_user_id)
        values (${workspaceId}, ${projects[0].id}, ${sprintId}, ${key}, ${title}, ${description}, ${type}, ${status}, ${priority}, ${points}, false, ${Array.isArray(body.labels) ? `{${body.labels.slice(0,8).map(x=>`"${String(x).replaceAll('"','').slice(0,60)}"`).join(",")}}` : "{}"}::text[], ${user.id}, ${user.id})
        returning id, key, title, description, type, status, priority, points, blocked, labels, sprint_id, project_id, created_at, updated_at`;
      rows[0].project_key = projects[0].key; rows[0].project_name = projects[0].name;
      try {
        await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id, detail) values (${workspaceId}, ${user.id}, 'created', 'issue', ${rows[0].id}, ${JSON.stringify({key:rows[0].key,title:rows[0].title,status:rows[0].status})}::jsonb)`;
      } catch { /* issue exists; audit is best-effort */ }
      await recordStatusHistory({ workspaceId, issueId: rows[0].id, issueKey: rows[0].key,
        fromStatus: null, toStatus: rows[0].status, source: "apex", actorUserId: user.id });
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
