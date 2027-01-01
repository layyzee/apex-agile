import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { canWrite } from "../../../../lib/roles";
import { recordStatusHistory } from "../../../../lib/integrations";

export const dynamic = "force-dynamic";

// One-time starter issues for a fresh workspace. Only seeds when empty.
export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const workspaceId = String(body.workspace_id || "");
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  const seeded = await sql`select count(*)::int as n from audit_log where workspace_id = ${workspaceId} and action = 'seeded'`;
  if (seeded[0].n > 0) return Response.json({ seeded: 0, reason: "already_seeded" });
  const existing = await sql`select count(*)::int as n from issues where workspace_id = ${workspaceId}`;
  if (existing[0].n > 0) return Response.json({ seeded: 0, reason: "already_has_issues" });
  const projects = await sql`select id, key from projects where workspace_id = ${workspaceId} order by created_at limit 1`;
  if (!projects[0]) return Response.json({ error: "no_project" }, { status: 400 });
  const sprintId = crypto.randomUUID();
  await sql`insert into sprints (id, workspace_id, project_id, name, goal, state, starts_on, ends_on)
            values (${sprintId}, ${workspaceId}, ${projects[0].id}, 'Sprint 1', 'Get the workspace running with real work', 'active', current_date, current_date + 13)`;
  const starter = [
    ["Set up your first sprint goal with the team", "task", "high", 3, "todo", false],
    ["Import your backlog from Admin (Jira CSV)", "task", "medium", 5, "todo", false],
    ["Invite your squad from Admin", "task", "high", 2, "todo", false],
    ["Agree Definition of Ready with Product", "story", "medium", 3, "todo", false],
    ["First standup: walk the board right to left", "task", "medium", 1, "todo", false],
  ];
  let i = 0;
  for (const [title, type, priority, points, status, blocked] of starter) {
    i += 1;
    const ins = await sql`insert into issues (workspace_id, project_id, sprint_id, key, title, type, priority, points, status, blocked, reporter_user_id, assignee_user_id)
              values (${workspaceId}, ${projects[0].id}, ${sprintId}, ${projects[0].key + "-" + (1000 + i)}, ${title}, ${type}, ${priority}, ${points}, ${status}, ${blocked}, ${user.id}, ${user.id})
              returning id, key, status`;
    await recordStatusHistory({ workspaceId, issueId: ins[0].id, issueKey: ins[0].key,
      fromStatus: null, toStatus: ins[0].status, source: "seed", actorUserId: user.id });
  }
  await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id) values (${workspaceId}, ${user.id}, 'seeded', 'workspace', ${workspaceId})`;
  return Response.json({ seeded: starter.length, sprint: "Sprint 1" }, { status: 201 });
}
