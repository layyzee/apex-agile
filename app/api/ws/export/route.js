import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { canWrite, isAdminRole } from "../../../../lib/roles";
import { getSettings, getPlanUsage } from "../../../../lib/settings";
import { toCsv } from "../../../../lib/csv";
import { writeAudit } from "../../../../lib/audit";
export const dynamic = "force-dynamic";

// GET /api/ws/export?workspace_id=&format=json|csv
// Data portability. Write roles only (viewer/guest are read-only and do
// not get bulk export); non-members 403. Every export is audit-logged.
// Caps keep one request bounded; `truncated` flags say when a cap bit.
const ISSUE_CAP = 5000, PAGE_CAP = 500, SUITE_CAP = 1000, ATTACH_CAP = 1000;
async function optional(promise) {
  try { return await promise; }
  catch (e) { if (e?.code === "42P01" || e?.code === "42703") return []; throw e; }
}

export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const u = new URL(req.url);
  const workspaceId = u.searchParams.get("workspace_id") || "";
  const format = (u.searchParams.get("format") || "json").toLowerCase();
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  if (!["json", "csv"].includes(format)) return Response.json({ error: "format_must_be_json_or_csv" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "export requires a write role; viewer/guest are read-only" }, { status: 403 });

  const wsRows = await sql`select id, name, slug, created_at from workspaces where id = ${workspaceId} limit 1`;
  if (!wsRows[0]) return Response.json({ error: "forbidden" }, { status: 403 });
  const workspace = wsRows[0];
  const issues = await sql`
    select i.key, i.title, i.description, i.type, i.status, i.priority, i.points,
           i.blocked, i.labels, p.key as project_key, i.sprint_id,
           i.assignee_user_id, i.reporter_user_id, i.created_at, i.updated_at
    from issues i join projects p on p.id = i.project_id
    where i.workspace_id = ${workspaceId}
    order by i.created_at limit ${ISSUE_CAP + 1}`;
  const issuesTruncated = issues.length > ISSUE_CAP;
  const issueRows = issues.slice(0, ISSUE_CAP);

  await writeAudit(workspaceId, user.id, "exported", "workspace", workspaceId,
    { format, issues: issueRows.length, truncated: issuesTruncated });

  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "csv") {
    const header = ["key", "title", "type", "status", "priority", "points", "blocked",
      "labels", "project_key", "sprint_id", "created_at", "updated_at"];
    const csv = toCsv(header, issueRows.map((i) => [
      i.key, i.title, i.type, i.status, i.priority, i.points ?? "", i.blocked,
      (i.labels || []).join(";"), i.project_key, i.sprint_id || "",
      i.created_at, i.updated_at,
    ]));
    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="apex-${workspace.slug}-issues-${stamp}.csv"`,
        "cache-control": "private, no-store",
        ...(issuesTruncated ? { "x-export-truncated": `issues capped at ${ISSUE_CAP}` } : {}),
      },
    });
  }

  const [projects, sprints, members, pages, suite, attachments, settings, planUsage] = await Promise.all([
    sql`select id, key, name, archived, created_at from projects where workspace_id = ${workspaceId} order by created_at limit 500`,
    sql`select id, project_id, name, goal, state, starts_on, ends_on, created_at from sprints where workspace_id = ${workspaceId} order by created_at limit 1000`,
    sql`select user_id, role, created_at from memberships where workspace_id = ${workspaceId} order by created_at limit 1000`,
    optional(sql`select id, title, left(body, 20000) as body, (length(body) > 20000) as body_truncated,
                        linked_issue_ids, author, project_key, created_at, updated_at
                 from workspace_pages where workspace_id = ${workspaceId} order by updated_at desc limit ${PAGE_CAP + 1}`),
    optional(sql`select id, kind, data, created_at, updated_at from workspace_suite_items
                 where workspace_id = ${workspaceId} and kind not in ('transition','billing_profile')
                 order by updated_at desc limit ${SUITE_CAP + 1}`),
    optional(sql`select id, issue_id, page_id, name, external_url, mime_type, size_bytes, note, created_by, created_at
                 from workspace_attachments where workspace_id = ${workspaceId} order by created_at desc limit ${ATTACH_CAP + 1}`),
    getSettings(workspaceId),
    getPlanUsage(workspaceId),
  ]);
  const payload = {
    exported_at: new Date().toISOString(),
    exported_by: user.id,
    workspace,
    plan: planUsage.plan, usage: planUsage.usage, plan_warnings: planUsage.warnings,
    settings: {
      onboarding: settings.onboarding || null,
      integrations: settings.integrations || null,
      // Billing identity only travels in an owner/admin's export.
      ...(isAdminRole(role) ? { billing_profile: settings.billing_profile || null } : {}),
    },
    projects, sprints, members,
    issues: issueRows,
    pages: pages.slice(0, PAGE_CAP),
    suite: suite.slice(0, SUITE_CAP),
    attachments: attachments.slice(0, ATTACH_CAP),
    truncated: {
      issues: issuesTruncated, pages: pages.length > PAGE_CAP,
      suite: suite.length > SUITE_CAP, attachments: attachments.length > ATTACH_CAP,
    },
    counts: {
      projects: projects.length, sprints: sprints.length, members: members.length,
      issues: issueRows.length, pages: Math.min(pages.length, PAGE_CAP),
      suite: Math.min(suite.length, SUITE_CAP), attachments: Math.min(attachments.length, ATTACH_CAP),
    },
  };
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="apex-${workspace.slug}-export-${stamp}.json"`,
      "cache-control": "private, no-store",
    },
  });
}
