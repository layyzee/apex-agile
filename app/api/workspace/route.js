import { sql } from "../../../lib/neon";
import { requireUser } from "../../../lib/auth/require";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const rows = await sql`
    select w.id, w.name, w.slug, m.role, w.created_at
    from memberships m join workspaces w on w.id = m.workspace_id
    where m.user_id = ${user.id} order by w.created_at`;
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
  await sql`insert into workspaces (id, name, slug, created_by) values (${wsId}, ${name}, ${slug}, ${user.id})`;
  await sql`insert into memberships (workspace_id, user_id, role) values (${wsId}, ${user.id}, 'owner')`;
  await sql`insert into projects (id, workspace_id, key, name, lead_user_id) values (${projectId}, ${wsId}, ${key}, ${name}, ${user.id})`;
  await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id) values (${wsId}, ${user.id}, 'created', 'workspace', ${wsId})`;
  return Response.json({ workspace: { id: wsId, name, slug, role: "owner" }, project: { id: projectId, key, name } }, { status: 201 });
}
