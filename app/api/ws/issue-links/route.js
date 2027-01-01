import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { canWrite } from "../../../../lib/roles";
import { writeAudit } from "../../../../lib/audit";
import { ensureIntegrationTables } from "../../../../lib/integrations";

export const dynamic = "force-dynamic";

// Blocked-by links between issues in one workspace. Session auth;
// viewer/guest read-only. Both issues must belong to the workspace —
// a link can never reach across the tenancy wall.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function guard(workspaceId) {
  const user = await requireUser();
  if (!user) return { error: Response.json({ error: "unauthenticated" }, { status: 401 }) };
  if (!UUID_RE.test(workspaceId || ""))
    return { error: Response.json({ error: "invalid_workspace_id" }, { status: 400 }) };
  const role = await requireMembership(user.id, workspaceId);
  if (!canWrite(role))
    return { error: Response.json(
      { error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 }) };
  return { user };
}

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const workspaceId = String(body.workspace_id || "");
  const issueId = String(body.issue_id || "");
  const blockedById = String(body.blocked_by_issue_id || "");
  const { user, error } = await guard(workspaceId);
  if (error) return error;
  if (!UUID_RE.test(issueId) || !UUID_RE.test(blockedById) || issueId === blockedById)
    return Response.json({ error: "invalid_link" }, { status: 400 });
  await ensureIntegrationTables();
  const found = await sql`
    select id, key from issues
    where workspace_id = ${workspaceId} and id in (${issueId}::uuid, ${blockedById}::uuid)`;
  if (found.length !== 2)
    return Response.json({ error: "issue_not_in_workspace" }, { status: 400 });
  const rows = await sql`
    insert into issue_links (workspace_id, issue_id, blocked_by_issue_id, created_by)
    values (${workspaceId}, ${issueId}, ${blockedById}, ${user.id})
    on conflict do nothing
    returning issue_id, blocked_by_issue_id`;
  // Naming a blocker means the issue is blocked; keep the flag truthful.
  await sql`update issues set blocked = true, updated_at = now()
            where id = ${issueId} and workspace_id = ${workspaceId} and status <> 'done'`;
  if (rows[0]) {
    const keyOf = (id) => found.find((r) => r.id === id)?.key;
    await writeAudit(workspaceId, user.id, "issue_blocked_by_added", "issue", issueId,
      { key: keyOf(issueId), blocked_by: keyOf(blockedById) });
  }
  return Response.json({ ok: true, created: !!rows[0] }, { status: rows[0] ? 201 : 200 });
}

export async function DELETE(req) {
  const params = new URL(req.url).searchParams;
  const workspaceId = params.get("workspace_id") || "";
  const issueId = params.get("issue_id") || "";
  const blockedById = params.get("blocked_by_issue_id") || "";
  const { user, error } = await guard(workspaceId);
  if (error) return error;
  if (!UUID_RE.test(issueId) || !UUID_RE.test(blockedById))
    return Response.json({ error: "invalid_link" }, { status: 400 });
  await ensureIntegrationTables();
  const rows = await sql`
    delete from issue_links
    where workspace_id = ${workspaceId} and issue_id = ${issueId}
      and blocked_by_issue_id = ${blockedById}
    returning issue_id`;
  if (rows[0])
    await writeAudit(workspaceId, user.id, "issue_blocked_by_removed", "issue", issueId,
      { blocked_by_issue_id: blockedById });
  return Response.json({ ok: true, removed: !!rows[0] });
}
