import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const workspaceId = new URL(req.url).searchParams.get("workspace_id");
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  const rows = await sql`
    select id, key, title, description, type, status, priority, points, blocked, labels, created_at, updated_at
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
  const maxes = await sql`select coalesce(max((regexp_match(key, '-(\d+)$'))[1]::int), 1000) as n from issues where workspace_id = ${workspaceId}`;
  const key = `${projects[0].key}-${Math.max(1000, maxes[0].n) + 1}`;
  const id = crypto.randomUUID();
  const type = ["story", "bug", "task"].includes(body.type) ? body.type : "story";
  const priority = ["critical", "high", "medium", "low"].includes(body.priority) ? body.priority : "medium";
  const points = Number.isFinite(body.points) ? Math.max(0, Math.min(100, Math.round(body.points))) : null;
  await sql`
    insert into issues (id, workspace_id, project_id, key, title, description, type, priority, points, reporter_user_id, assignee_user_id)
    values (${id}, ${workspaceId}, ${projects[0].id}, ${key}, ${title}, ${body.description || null}, ${type}, ${priority}, ${points}, ${user.id}, ${user.id})`;
  return Response.json({ issue: { id, key, title, type, priority, points, status: "todo" } }, { status: 201 });
}
