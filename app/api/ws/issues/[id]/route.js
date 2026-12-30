import { sql } from "../../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../../lib/auth/require";
import { fireAutomation } from "../../../../../lib/suite";

export const dynamic = "force-dynamic";

export async function PATCH(req, { params }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const rows = await sql`select i.workspace_id, p.key as project_key, p.name as project_name from issues i join projects p on p.id=i.project_id where i.id = ${id} limit 1`;
  if (!rows[0]) return Response.json({ error: "not_found" }, { status: 404 });
  const role = await requireMembership(user.id, rows[0].workspace_id);
  if (!role || role === "viewer") return Response.json({ error: "forbidden" }, { status: 403 });
  const status = /^[a-z][a-z0-9_]{0,39}$/.test(body.status||"") ? body.status : null;
  const title = body.title ? String(body.title).trim().slice(0, 200) : null;
  const blocked = typeof body.blocked === "boolean" ? body.blocked : null;
  const priority = ["critical", "high", "medium", "low"].includes(body.priority) ? body.priority : null;
  const type = ["story", "task", "bug", "epic"].includes(body.type) ? body.type : null;
  const points = Number.isFinite(body.points)
    ? Math.max(0, Math.min(100, Math.round(body.points))) : null;
  // description: absent -> keep (null coalesces), present -> set, "" clears.
  const description = "description" in body
    ? String(body.description ?? "").slice(0, 5000) : null;
  const updated = await sql`
    update issues set
      status = coalesce(${status}, status),
      title = coalesce(${title}, title),
      blocked = coalesce(${blocked}, blocked),
      priority = coalesce(${priority}, priority),
      type = coalesce(${type}, type),
      points = coalesce(${points}, points),
      description = coalesce(${description}, description),
      updated_at = now()
    where id = ${id}
    returning id, key, title, description, type, status, priority, points, blocked, labels, updated_at`;
  await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id)
            values (${rows[0].workspace_id}, ${user.id}, 'updated', 'issue', ${id})`;
  updated[0].project_key = rows[0].project_key; updated[0].project_name = rows[0].project_name;
  const automation = status ? await fireAutomation(rows[0].workspace_id, "issue_transitioned", updated[0]) : [];
  return Response.json({ issue: updated[0], automation });
}

export async function DELETE(req, { params }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const rows = await sql`select workspace_id from issues where id = ${id} limit 1`;
  if (!rows[0]) return Response.json({ error: "not_found" }, { status: 404 });
  const role = await requireMembership(user.id, rows[0].workspace_id);
  if (!["owner", "admin", "scrum_master"].includes(role)) return Response.json({ error: "forbidden" }, { status: 403 });
  await sql`delete from issues where id = ${id}`;
  return Response.json({ ok: true });
}
