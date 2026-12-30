import { sql } from "../../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../../lib/auth/require";

export const dynamic = "force-dynamic";

async function ensureTable() {
  await sql`
    create table if not exists workspace_pages (
      id text primary key,
      workspace_id text not null,
      title text not null,
      body text not null default '',
      linked_issue_ids jsonb not null default '[]'::jsonb,
      author text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )`;
}

function cleanLinkedIds(value) {
  if (!Array.isArray(value)) return null;
  return [...new Set(value.filter((v) => typeof v === "string").map((v) => v.slice(0, 100)))].slice(0, 50);
}

// Loads the page and checks membership. Returns { page, role } or a Response.
async function loadPageForUser(user, id) {
  await ensureTable();
  const rows = await sql`
    select id, workspace_id, title, body, linked_issue_ids, author, created_at, updated_at
    from workspace_pages where id = ${id} limit 1`;
  if (!rows[0]) return { error: Response.json({ error: "not_found" }, { status: 404 }) };
  const role = await requireMembership(user.id, rows[0].workspace_id);
  if (!role) return { error: Response.json({ error: "forbidden" }, { status: 403 }) };
  return { page: rows[0], role };
}

// PATCH {title?, body?, linked_issue_ids?} -> updated page. Viewer read-only.
export async function PATCH(req, { params }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const { page, role, error } = await loadPageForUser(user, id);
  if (error) return error;
  if (role === "viewer") return Response.json({ error: "forbidden" }, { status: 403 });
  const title = body.title ? String(body.title).trim().slice(0, 200) : null;
  // body: absent -> keep (null coalesces), present -> set, "" clears.
  const text = "body" in body ? String(body.body ?? "").slice(0, 50000) : null;
  const linked = cleanLinkedIds(body.linked_issue_ids);
  const linkedJson = linked === null ? null : JSON.stringify(linked);
  const rows = await sql`
    update workspace_pages set
      title = coalesce(${title}, title),
      body = coalesce(${text}, body),
      linked_issue_ids = coalesce(${linkedJson}::jsonb, linked_issue_ids),
      updated_at = now()
    where id = ${page.id}
    returning id, workspace_id, title, body, linked_issue_ids, author, created_at, updated_at`;
  return Response.json({ page: rows[0] });
}

// DELETE -> remove page. Viewer read-only.
export async function DELETE(req, { params }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  const { page, role, error } = await loadPageForUser(user, id);
  if (error) return error;
  if (role === "viewer") return Response.json({ error: "forbidden" }, { status: 403 });
  await sql`delete from workspace_pages where id = ${page.id}`;
  return Response.json({ ok: true });
}
