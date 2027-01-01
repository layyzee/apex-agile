import {
  READ_SCOPE, authenticateBearer, clientIp, corsHeaders,
  dependencySnapshot, integrationRateLimiter,
} from "../../../../../lib/integrations";
import { writeAudit } from "../../../../../lib/audit";

export const dynamic = "force-dynamic";

// GET /api/integrations/dependency-radar/snapshot
// Bearer-token auth, issues:read scope ONLY: an issues:create token
// (SpecForge/IncidentOps) is refused here, and this read token is
// refused by every push endpoint. Returns the dependency-relevant
// slice of the token's workspace: projects, blocked/linked issues
// (minimal fields, no descriptions), blocked-by links, deep links.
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
  const auth = await authenticateBearer(req, READ_SCOPE);
  if (!auth.token)
    return Response.json(
      { error: auth.error, detail: auth.detail }, { status: auth.status, headers: cors });
  if (!integrationRateLimiter.check(`token:${auth.token.id}`).allowed)
    return Response.json({ error: "rate_limited" }, { status: 429, headers: cors });
  const origin = new URL(req.url).origin;
  const snapshot = await dependencySnapshot(auth.token, origin);
  await writeAudit(auth.token.workspace_id, auth.token.created_by,
    "dependency_snapshot_read", "api_token", auth.token.id, {
      token_name: auth.token.name,
      projects: snapshot.projects.length,
      issues: snapshot.issues.length,
      links: snapshot.links.length,
    });
  return Response.json(snapshot,
    { headers: { ...cors, "cache-control": "private, no-store" } });
}
