import { sql } from "../../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../../lib/auth/require";
import { canWrite } from "../../../../../lib/roles";
export const dynamic = "force-dynamic";

// PATCH/DELETE one page by id. The client (components/apex/api.js
// pageSaveRemote/pageDeleteRemote) already calls these; they did not
// exist server-side before P2. Membership is checked against the page's
// own workspace (cross-tenant 403); viewer/guest are read-only.
async function loadPage(id) {
  try {
    const rows = await sql`select id, workspace_id, title, body, linked_issue_ids, author, project_key, created_at, updated_at
                           from workspace_pages where id = ${id} limit 1`;
    return rows[0] || null;
  } catch (e) { if (e?.code === "42P01") return null; throw e; }
}

export async function PATCH(req, { params }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const page = await loadPage(id);
  if (!page) return Response.json({ error: "not_found" }, { status: 404 });
  const role = await requireMembership(user.id, page.workspace_id);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  const title = body.title != null ? String(body.title).trim().slice(0, 200) : null;
  if (title === "") return Response.json({ error: "title_required" }, { status: 400 });
  const text = body.body != null ? String(body.body).slice(0, 50000) : null;
  const linked = Array.isArray(body.linked_issue_ids)
    ? [...new Set(body.linked_issue_ids.filter((v) => typeof v === "string").map((v) => v.slice(0, 100)))].slice(0, 50)
    : null;
  const rows = await sql`
    update workspace_pages set
      title = coalesce(${title}, title),
      body = coalesce(${text}, body),
      linked_issue_ids = coalesce(${linked ? JSON.stringify(linked) : null}::jsonb, linked_issue_ids),
      project_key = coalesce(${body.project_key != null ? String(body.project_key).slice(0, 20) : null}, project_key),
      updated_at = now()
    where id = ${id}
    returning id, workspace_id, title, body, linked_issue_ids, author, project_key, created_at, updated_at`;
  return Response.json({ page: rows[0] });
}

export async function DELETE(req, { params }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const page = await loadPage(id);
  if (!page) return Response.json({ error: "not_found" }, { status: 404 });
  const role = await requireMembership(user.id, page.workspace_id);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  await sql`delete from workspace_pages where id = ${id}`;
  return Response.json({ ok: true });
}
