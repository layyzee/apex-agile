import { sql } from "../../../../../lib/neon";
import {
  authenticateBearer, clientIp, corsHeaders, integrationRateLimiter,
} from "../../../../../lib/integrations";

export const dynamic = "force-dynamic";

// GET /api/integrations/incidentops/projects
// Bearer-token auth (issues:create scope). Lists the projects in the
// token's workspace so IncidentOps can offer a project picker before push.
// CORS is allowlist-only; a disallowed origin gets no ACAO header.

export async function OPTIONS(req) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(req.headers.get("origin"), "GET,OPTIONS"),
  });
}

export async function GET(req) {
  const cors = corsHeaders(req.headers.get("origin"), "GET,OPTIONS");
  if (!integrationRateLimiter.check(`ip:${clientIp(req)}`).allowed)
    return Response.json({ error: "rate_limited" }, { status: 429, headers: cors });
  const auth = await authenticateBearer(req);
  if (!auth.token)
    return Response.json(
      { error: auth.error, detail: auth.detail }, { status: auth.status, headers: cors });
  if (!integrationRateLimiter.check(`token:${auth.token.id}`).allowed)
    return Response.json({ error: "rate_limited" }, { status: 429, headers: cors });
  const projects = await sql`
    select id, key, name from projects
    where workspace_id = ${auth.token.workspace_id} and archived = false
    order by created_at limit 100`;
  const ws = await sql`select name from workspaces where id = ${auth.token.workspace_id} limit 1`;
  return Response.json(
    { workspace: { id: auth.token.workspace_id, name: ws[0]?.name || null },
      workspace_id: auth.token.workspace_id, projects },
    { headers: { ...cors, "cache-control": "private, no-store" } });
}
