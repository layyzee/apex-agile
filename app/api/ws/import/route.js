import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
export const dynamic = "force-dynamic";
// POST {workspace_id, csv} Jira-style CSV: Summary,Issue Type,Priority,Story Points,Status
export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const role = await requireMembership(user.id, String(body.workspace_id || ""));
  if (!role || role === "viewer") return Response.json({ error: "forbidden" }, { status: 403 });
  const lines = String(body.csv || "").split(/\r?\n/).filter(l => l.trim()).slice(0, 201);
  if (lines.length < 2) return Response.json({ error: "csv_needs_header_and_rows" }, { status: 400 });
  const parse = (line) => { const out=[]; let cur="",q=false;
    for (const ch of line) { if (ch==='"') q=!q; else if (ch===','&&!q){out.push(cur.trim());cur="";} else cur+=ch; }
    out.push(cur.trim()); return out; };
  const head = parse(lines[0]).map(h => h.toLowerCase());
  const idx = (names) => head.findIndex(h => names.includes(h));
  const iTitle = idx(["summary","title","issue summary"]), iType = idx(["issue type","type"]),
        iPri = idx(["priority"]), iPts = idx(["story points","points","custom field (story points)"]),
        iStatus = idx(["status"]);
  if (iTitle < 0) return Response.json({ error: "summary_column_required" }, { status: 400 });
  const projects = await sql`select id, key from projects where workspace_id = ${body.workspace_id} order by created_at limit 1`;
  if (!projects[0]) return Response.json({ error: "no_project" }, { status: 400 });
  const maxes = await sql`select coalesce(max((regexp_match(key, '-(\\d+)$'))[1]::int), 1000) as n from issues where workspace_id = ${body.workspace_id}`;
  let n = Math.max(1000, Number(maxes[0].n) || 1000) - 1000, imported = 0;
  const statusMap = { "to do":"todo", "in progress":"in_progress", "in review":"in_review", "done":"done" };
  for (const line of lines.slice(1)) {
    const c = parse(line); const title = (c[iTitle] || "").slice(0, 200);
    if (!title) continue;
    n += 1;
    const type = /bug/i.test(c[iType]||"") ? "bug" : /epic/i.test(c[iType]||"") ? "epic" : /task/i.test(c[iType]||"") ? "task" : "story";
    const pri = /critical|highest/i.test(c[iPri]||"") ? "critical" : /high/i.test(c[iPri]||"") ? "high" : /low/i.test(c[iPri]||"") ? "low" : "medium";
    const pts = Math.max(0, Math.min(100, parseInt(c[iPts]) || 0));
    const status = statusMap[(c[iStatus]||"").toLowerCase()] || "todo";
    await sql`insert into issues (workspace_id, project_id, key, title, type, priority, points, status, reporter_user_id, assignee_user_id)
              values (${body.workspace_id}, ${projects[0].id}, ${projects[0].key + "-" + (1000 + n)}, ${title}, ${type}, ${pri}, ${pts}, ${status}, ${user.id}, ${user.id})`;
    imported += 1;
  }
  return Response.json({ imported }, { status: 201 });
}
