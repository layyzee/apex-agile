import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";

export const dynamic = "force-dynamic";

// GET ?workspace_id= -> sprints in the workspace. Members only.
// Lets seeded/server sprint history (e.g. the demo workspace) drive
// Reports velocity instead of a browser-local overlay alone.
export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const workspaceId = new URL(req.url).searchParams.get("workspace_id");
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  const rows = await sql`
    select id, workspace_id, project_id, name, goal, state, starts_on, ends_on, created_at
    from sprints where workspace_id = ${workspaceId}
    order by starts_on nulls last, created_at`;
  return Response.json({ sprints: rows });
}
