import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { canWrite, isAdminRole } from "../../../../lib/roles";
import { ensureP2Tables } from "../../../../lib/settings";
import { sanitizeAttachment, ATTACHMENT_STORAGE } from "../../../../lib/validate";
import { writeAudit } from "../../../../lib/audit";
export const dynamic = "force-dynamic";

// Attachments are METADATA ONLY. File storage is not configured (₹0
// free-tier rule), so no file bytes are accepted or stored — a record is
// a name + optional external http(s) link + declared mime/size. Every
// response carries the honest `storage` label for the UI to show.
//
// GET    ?workspace_id=&issue_id=&limit=   any member (viewer/guest read)
// POST   {workspace_id, name, external_url?, mime_type?, size_bytes?,
//         note?, issue_id?, page_id?}      write roles only
// DELETE ?workspace_id=&id=                uploader or owner/admin

export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const u = new URL(req.url);
  const workspaceId = u.searchParams.get("workspace_id") || "";
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  const issueId = u.searchParams.get("issue_id") || null;
  const limit = Math.max(1, Math.min(200, Number(u.searchParams.get("limit")) || 100));
  let rows = [];
  try {
    rows = await sql`
      select id, workspace_id, issue_id, page_id, name, external_url, mime_type,
             size_bytes, note, created_by, created_at
      from workspace_attachments
      where workspace_id = ${workspaceId}
        and (${issueId}::text is null or issue_id = ${issueId})
      order by created_at desc limit ${limit}`;
  } catch (e) { if (e?.code !== "42P01") throw e; } // table not created yet
  return Response.json({ attachments: rows, storage: ATTACHMENT_STORAGE });
}

export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const workspaceId = String(body.workspace_id || "");
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  const { errors, value } = sanitizeAttachment(body);
  if (errors.length) return Response.json({ error: "invalid_attachment", errors }, { status: 400 });
  // Linked issue must belong to this workspace (cross-tenant guard).
  if (value.issue_id) {
    const issue = await sql`select id from issues where id::text = ${value.issue_id} and workspace_id = ${workspaceId} limit 1`;
    if (!issue[0]) return Response.json({ error: "issue_not_found_in_workspace" }, { status: 400 });
  }
  await ensureP2Tables();
  const id = crypto.randomUUID();
  const rows = await sql`
    insert into workspace_attachments
      (id, workspace_id, issue_id, page_id, name, external_url, mime_type, size_bytes, note, created_by)
    values (${id}, ${workspaceId}, ${value.issue_id}, ${value.page_id}, ${value.name},
            ${value.external_url}, ${value.mime_type}, ${value.size_bytes}, ${value.note}, ${user.id})
    returning id, workspace_id, issue_id, page_id, name, external_url, mime_type,
              size_bytes, note, created_by, created_at`;
  await writeAudit(workspaceId, user.id, "attachment_added", "attachment", id, { name: value.name, issue_id: value.issue_id });
  return Response.json({ attachment: rows[0], storage: ATTACHMENT_STORAGE }, { status: 201 });
}

export async function DELETE(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const u = new URL(req.url);
  const workspaceId = u.searchParams.get("workspace_id") || "";
  const id = u.searchParams.get("id") || "";
  if (!workspaceId || !id) return Response.json({ error: "workspace_id_and_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  await ensureP2Tables();
  // Scoped lookup: an attachment from another workspace reads as
  // forbidden, never as deletable (and its existence is not confirmed
  // beyond what the caller already supplied).
  const rows = await sql`select id, created_by, name from workspace_attachments
                         where id = ${id} and workspace_id = ${workspaceId} limit 1`;
  if (!rows[0]) return Response.json({ error: "forbidden" }, { status: 403 });
  if (rows[0].created_by !== user.id && !isAdminRole(role))
    return Response.json({ error: "forbidden", detail: "only the uploader or an owner/admin can delete this attachment" }, { status: 403 });
  await sql`delete from workspace_attachments where id = ${id} and workspace_id = ${workspaceId}`;
  await writeAudit(workspaceId, user.id, "attachment_deleted", "attachment", id, { name: rows[0].name });
  return Response.json({ ok: true, storage: ATTACHMENT_STORAGE });
}
