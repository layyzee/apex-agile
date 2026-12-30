import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
export const dynamic = "force-dynamic";

// GET /api/ws/search?workspace_id=&q=&limit=
// Workspace-scoped search over issues, pages and suite items (ILIKE;
// bounded per type). Any member may search, viewer/guest included —
// search is a read. billing_profile and transition history are never
// returned. Cross-tenant: non-members get 403, results are filtered by
// workspace_id in every query.
const escapeLike = (s) => s.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
async function optional(promise) {
  try { return await promise; }
  catch (e) { if (e?.code === "42P01") return []; throw e; }
}

export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const u = new URL(req.url);
  const workspaceId = u.searchParams.get("workspace_id") || "";
  const q = String(u.searchParams.get("q") || "").trim().slice(0, 100);
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  if (q.length < 2) return Response.json({ error: "query_too_short", detail: "q must be at least 2 characters" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  const limit = Math.max(1, Math.min(50, Number(u.searchParams.get("limit")) || 20));
  const pattern = `%${escapeLike(q)}%`;

  const [issues, pages, suite] = await Promise.all([
    sql`select i.id, i.key, i.title, i.type, i.status, i.priority, p.key as project_key,
               left(coalesce(i.description,''), 200) as snippet, i.updated_at
        from issues i join projects p on p.id = i.project_id
        where i.workspace_id = ${workspaceId}
          and (i.title ilike ${pattern} escape '\\' or i.key ilike ${pattern} escape '\\'
               or coalesce(i.description,'') ilike ${pattern} escape '\\')
        order by i.updated_at desc limit ${limit}`,
    optional(sql`select id, title, project_key, left(body, 200) as snippet, updated_at
        from workspace_pages
        where workspace_id = ${workspaceId}
          and (title ilike ${pattern} escape '\\' or body ilike ${pattern} escape '\\')
        order by updated_at desc limit ${limit}`),
    optional(sql`select id, kind, left(data::text, 300) as snippet, updated_at
        from workspace_suite_items
        where workspace_id = ${workspaceId}
          and kind not in ('transition','billing_profile','automation_log')
          and data::text ilike ${pattern} escape '\\'
        order by updated_at desc limit ${limit}`),
  ]);

  return Response.json({
    query: q,
    results: { issues, pages, suite },
    counts: { issues: issues.length, pages: pages.length, suite: suite.length },
    limit_per_type: limit,
  }, { headers: { "cache-control": "private, no-store" } });
}
