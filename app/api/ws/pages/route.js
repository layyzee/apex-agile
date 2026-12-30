import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { canWrite } from "../../../../lib/roles";

export const dynamic = "force-dynamic";

// Workspace Pages (docs beside the board). Table is created lazily on the
// write path only (memoized per process) so no migration step is needed on
// the free Neon tier; GET never runs DDL — a missing table reads as empty.
let pagesTableReady = null;
function ensureTable() {
  if (!pagesTableReady) {
    pagesTableReady = (async () => {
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
      await sql`alter table workspace_pages add column if not exists project_key text`;
    })().catch((e) => { pagesTableReady = null; throw e; });
  }
  return pagesTableReady;
}

function cleanLinkedIds(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v) => typeof v === "string").map((v) => v.slice(0, 100)))].slice(0, 50);
}

// GET ?workspace_id= -> pages in the workspace. Members only (viewer may read).
export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const workspaceId = new URL(req.url).searchParams.get("workspace_id") || "";
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  let rows = [];
  try {
    rows = await sql`
      select id, workspace_id, title, body, linked_issue_ids, author, project_key, created_at, updated_at
      from workspace_pages where workspace_id = ${workspaceId}
      order by updated_at desc limit 200`;
  } catch (e) {
    if (e?.code !== "42P01") throw e; // table not created yet: no pages
  }
  return Response.json({ pages: rows });
}

// POST {workspace_id, title, body, linked_issue_ids} -> created page.
// Viewer/guest are read-only.
export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const workspaceId = String(body.workspace_id || "");
  const title = String(body.title || "").trim().slice(0, 200);
  if (!workspaceId || !title) return Response.json({ error: "workspace_id_and_title_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  await ensureTable();
  const id = crypto.randomUUID();
  const text = String(body.body || "").slice(0, 50000);
  const linked = cleanLinkedIds(body.linked_issue_ids);
  const author = user.name || user.email || null;
  const rows = await sql`
    insert into workspace_pages (id, workspace_id, title, body, linked_issue_ids, author, project_key)
    values (${id}, ${workspaceId}, ${title}, ${text}, ${JSON.stringify(linked)}::jsonb, ${author}, ${body.project_key ? String(body.project_key).slice(0,20) : null})
    returning id, workspace_id, title, body, linked_issue_ids, author, project_key, created_at, updated_at`;
  return Response.json({ page: rows[0] }, { status: 201 });
}
