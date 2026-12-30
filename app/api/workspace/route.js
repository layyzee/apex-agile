import { sql } from "../../../lib/neon";
import { requireUser, requireMembership } from "../../../lib/auth/require";
import { ensureP2Tables } from "../../../lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const rows = await sql`
    select w.id, w.name, w.slug, m.role, w.created_at
    from memberships m join workspaces w on w.id = m.workspace_id
    where m.user_id = ${user.id} order by w.created_at`;
  // plan column may not exist pre-migration; default to free then.
  try {
    const plans = await sql`
      select w.id, w.plan from memberships m join workspaces w on w.id = m.workspace_id
      where m.user_id = ${user.id}`;
    const byId = Object.fromEntries(plans.map((p) => [p.id, p.plan || "free"]));
    for (const r of rows) r.plan = byId[r.id] || "free";
  } catch (e) {
    if (e?.code !== "42703") throw e;
    for (const r of rows) r.plan = "free";
  }
  const projects = await sql`select p.id, p.workspace_id, p.key, p.name, p.archived, p.created_at from projects p join memberships m on m.workspace_id=p.workspace_id where m.user_id=${user.id} order by case p.key when 'NW' then 1 when 'MOB' then 2 when 'PLT' then 3 when 'POR' then 4 when 'DAT' then 5 else 6 end, p.created_at`;
  return Response.json({ user: { id: user.id, email: user.email, name: user.name }, workspaces: rows, projects });
}

export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim().slice(0, 80);
  if (!name) return Response.json({ error: "name_required" }, { status: 400 });
  const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "workspace";
  const slug = `${slugBase}-${Math.random().toString(36).slice(2, 8)}`;
  const wsId = crypto.randomUUID();
  const projectId = crypto.randomUUID();
  const key = (name.replace(/[^A-Za-z]/g, "").slice(0, 3) || "APX").toUpperCase();
  // Best-effort P2 migration so the new workspace gets the plan column;
  // workspace creation must not fail if DDL is unavailable.
  await ensureP2Tables().catch((e) => console.error("ensureP2Tables failed", e?.code || e?.message));
  await sql`insert into workspaces (id, name, slug, created_by) values (${wsId}, ${name}, ${slug}, ${user.id})`;
  await sql`insert into memberships (workspace_id, user_id, role) values (${wsId}, ${user.id}, 'owner')`;
  await sql`insert into projects (id, workspace_id, key, name, lead_user_id) values (${projectId}, ${wsId}, ${key}, ${name}, ${user.id})`;
  await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id) values (${wsId}, ${user.id}, 'created', 'workspace', ${wsId})`;
  return Response.json({ workspace: { id: wsId, name, slug, role: "owner", plan: "free" }, project: { id: projectId, key, name } }, { status: 201 });
}

// DELETE {workspace_id, confirm_name} — owner only, and confirm_name must
// exactly match the workspace name (trimmed). Deletes the workspace row
// (FK cascade clears memberships/projects/issues/sprints/invitations/
// audit) plus the text-keyed side tables that have no FK. Irreversible;
// export first. Note: the audit row for this deletion cannot outlive the
// workspace (audit_log cascades), so the response is the receipt.
export async function DELETE(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const workspaceId = String(body.workspace_id || "");
  const confirmName = String(body.confirm_name || "").trim();
  if (!workspaceId || !confirmName)
    return Response.json({ error: "workspace_id_and_confirm_name_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (role !== "owner")
    return Response.json({ error: "forbidden", detail: "only the workspace owner can delete the workspace" }, { status: 403 });
  const rows = await sql`select id, name, slug from workspaces where id = ${workspaceId} limit 1`;
  if (!rows[0]) return Response.json({ error: "forbidden" }, { status: 403 });
  if (confirmName !== rows[0].name.trim())
    return Response.json({ error: "confirm_name_mismatch", detail: "confirm_name must exactly match the workspace name" }, { status: 400 });
  // Text-keyed side tables (no FK cascade). Missing table = nothing to do.
  for (const table of ["workspace_pages", "workspace_suite_items", "workspace_settings", "workspace_attachments"]) {
    try { await sql.query(`delete from ${table} where workspace_id = $1`, [workspaceId]); }
    catch (e) { if (e?.code !== "42P01") throw e; }
  }
  await sql`delete from workspaces where id = ${workspaceId}`;
  return Response.json({
    ok: true,
    deleted: { id: rows[0].id, name: rows[0].name, slug: rows[0].slug },
    deleted_by: user.id, deleted_at: new Date().toISOString(),
  });
}
