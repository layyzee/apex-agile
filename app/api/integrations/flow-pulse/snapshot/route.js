import {
  FLOW_PULSE_ORIGIN, READ_SCOPE, authenticateBearer, clientIp, corsHeaders,
  flowSnapshot, integrationRateLimiter, parseFlowDays,
} from "../../../../../lib/integrations";
import { writeAudit } from "../../../../../lib/audit";

export const dynamic = "force-dynamic";

// GET /api/integrations/flow-pulse/snapshot?days=7|28|90
// Bearer-token auth, issues:read scope ONLY (same read token as
// Dependency Radar): an issues:create token is refused here, and this
// read token is refused by every push endpoint. Returns the token
// workspace's issues (minimal fields) plus recorded status history.
// History recording starts at ship — history_since says when; there is
// no backfilled past. Flow Pulse's origin is CORS-allowed on THIS
// endpoint only.
const corsFor = (req) => {
  const headers = corsHeaders(req.headers.get("origin"), "GET,OPTIONS", [FLOW_PULSE_ORIGIN]);
  // Flow Pulse reads Retry-After on 429 to say when to try again.
  if (headers["Access-Control-Allow-Origin"])
    headers["Access-Control-Expose-Headers"] = "retry-after";
  return headers;
};
const rateLimited = (cors, check) => Response.json(
  { error: "rate_limited" },
  { status: 429, headers: { ...cors,
    "retry-after": String(Math.max(1, Math.ceil((check.retryAfterMs || 0) / 1000))) } });

export async function OPTIONS(req) {
  return new Response(null, { status: 204, headers: corsFor(req) });
}

export async function GET(req) {
  const cors = corsFor(req);
  const parsed = parseFlowDays(new URL(req.url).searchParams.get("days"));
  if (parsed.error)
    return Response.json({ error: parsed.error }, { status: 400, headers: cors });
  const ipCheck = integrationRateLimiter.check(`ip:${clientIp(req)}`);
  if (!ipCheck.allowed) return rateLimited(cors, ipCheck);
  const auth = await authenticateBearer(req, READ_SCOPE);
  if (!auth.token)
    return Response.json(
      { error: auth.error, detail: auth.detail }, { status: auth.status, headers: cors });
  const tokenCheck = integrationRateLimiter.check(`token:${auth.token.id}`);
  if (!tokenCheck.allowed) return rateLimited(cors, tokenCheck);
  const origin = new URL(req.url).origin;
  const snapshot = await flowSnapshot(auth.token, origin, parsed.days);
  await writeAudit(auth.token.workspace_id, auth.token.created_by,
    "flow_snapshot_read", "api_token", auth.token.id, {
      token_name: auth.token.name,
      period_days: parsed.days,
      issues: snapshot.issues.length,
      history: snapshot.history.length,
    });
  return Response.json(snapshot,
    { headers: { ...cors, "cache-control": "private, no-store" } });
}
