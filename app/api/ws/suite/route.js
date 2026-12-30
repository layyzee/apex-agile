import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { ensureSuiteTable, SUITE_KINDS, SENSITIVE_SUITE_KINDS } from "../../../../lib/suite";
import { canWrite, isAdminRole } from "../../../../lib/roles";
export const dynamic = "force-dynamic";
// Kinds: service, incident, automation, automation_log (server-written),
// workflow, issue_type, transition (history), github, slack,
// billing_profile (owner/admin only), attachment (metadata only),
// automation_template. Viewer/guest are read-only on every write here.
const clean = (d) => { if (!d || typeof d !== "object" || Array.isArray(d)) return {}; const s = JSON.stringify(d); return s.length > 20000 ? {} : d; };
// Attachment-kind items are metadata + external link only; a data: URL
// would smuggle file bytes into jsonb, so reject it like the attachments API.
const hasBlobUrl = (d) => Object.values(d || {}).some(
  (v) => typeof v === "string" && /^\s*(data:|blob:|javascript:)/i.test(v));

export async function GET(req) {
  const user = await requireUser(); if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const u = new URL(req.url); const ws = u.searchParams.get("workspace_id") || ""; const kind = u.searchParams.get("kind") || "";
  if (!ws) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, ws); if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  if (SENSITIVE_SUITE_KINDS.includes(kind) && !isAdminRole(role))
    return Response.json({ error: "forbidden", detail: "billing profile is owner/admin only" }, { status: 403 });
  // GET never runs DDL: a missing table reads as empty. Transition history
  // and billing_profile are excluded from the unfiltered list.
  let rows = [];
  try {
    rows = kind && SUITE_KINDS.includes(kind)
      ? await sql`select id,kind,data,created_at,updated_at from workspace_suite_items where workspace_id=${ws} and kind=${kind} order by updated_at desc limit 300`
      : await sql`select id,kind,data,created_at,updated_at from workspace_suite_items where workspace_id=${ws} and kind not in ('transition','billing_profile') order by updated_at desc limit 500`;
  } catch (e) { if (e?.code !== "42P01") throw e; }
  return Response.json({ items: rows });
}

export async function POST(req) {
  const user = await requireUser(); if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({})); const ws = String(body.workspace_id || ""); const kind = String(body.kind || "");
  if (!ws || !SUITE_KINDS.includes(kind) || kind === "automation_log") return Response.json({ error: "workspace_id_and_kind_required" }, { status: 400 });
  const role = await requireMembership(user.id, ws);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  if (SENSITIVE_SUITE_KINDS.includes(kind) && !isAdminRole(role))
    return Response.json({ error: "forbidden", detail: "billing profile is owner/admin only" }, { status: 403 });
  const data = clean(body.data);
  if (kind === "attachment" && hasBlobUrl(data))
    return Response.json({ error: "attachment_metadata_only", detail: "File storage is not configured; store an external http(s) link, not file data." }, { status: 400 });
  await ensureSuiteTable(); const id = crypto.randomUUID();
  const rows = await sql`insert into workspace_suite_items(id,workspace_id,kind,data,created_by) values(${id},${ws},${kind},${JSON.stringify(data)}::jsonb,${user.id}) returning id,kind,data,created_at,updated_at`;
  return Response.json({ item: rows[0] }, { status: 201 });
}

export async function PATCH(req) {
  const user = await requireUser(); if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({})); const id = String(body.id || ""); if (!id) return Response.json({ error: "id_required" }, { status: 400 });
  await ensureSuiteTable();
  const cur = await sql`select workspace_id,kind,data from workspace_suite_items where id=${id} limit 1`;
  if (!cur[0]) return Response.json({ error: "not_found" }, { status: 404 });
  const role = await requireMembership(user.id, cur[0].workspace_id);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  if (SENSITIVE_SUITE_KINDS.includes(cur[0].kind) && !isAdminRole(role))
    return Response.json({ error: "forbidden", detail: "billing profile is owner/admin only" }, { status: 403 });
  const data = { ...(cur[0].data || {}), ...clean(body.data) };
  if (cur[0].kind === "attachment" && hasBlobUrl(data))
    return Response.json({ error: "attachment_metadata_only", detail: "File storage is not configured; store an external http(s) link, not file data." }, { status: 400 });
  const rows = await sql`update workspace_suite_items set data=${JSON.stringify(data)}::jsonb,updated_at=now() where id=${id} returning id,kind,data,created_at,updated_at`;
  return Response.json({ item: rows[0] });
}

export async function DELETE(req) {
  const user = await requireUser(); if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") || ""; if (!id) return Response.json({ error: "id_required" }, { status: 400 });
  await ensureSuiteTable();
  const cur = await sql`select workspace_id,kind from workspace_suite_items where id=${id} limit 1`;
  if (!cur[0]) return Response.json({ error: "not_found" }, { status: 404 });
  const role = await requireMembership(user.id, cur[0].workspace_id);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  if (SENSITIVE_SUITE_KINDS.includes(cur[0].kind) && !isAdminRole(role))
    return Response.json({ error: "forbidden", detail: "billing profile is owner/admin only" }, { status: 403 });
  await sql`delete from workspace_suite_items where id=${id}`;
  return Response.json({ ok: true });
}
