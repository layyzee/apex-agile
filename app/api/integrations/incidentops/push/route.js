import {
  MAX_PAYLOAD_BYTES, authenticateBearer, clientIp, corsHeaders,
  integrationRateLimiter, pushFollowup, validateFollowupPayload,
} from "../../../../../lib/integrations";

export const dynamic = "force-dynamic";

// POST /api/integrations/incidentops/push
// Pushes one OPEN IncidentOps follow-up action into Apex as an issue
// (completed follow-ups are refused). Idempotent on
// (workspace, 'incidentops', external_id): first push creates
// (201, action "created"), re-push updates title/description/points/
// labels and leaves status untouched (200, action "updated").
// Bearer-token auth; CORS allowlist only; 64KB payload cap;
// 120 requests/hour per token and per IP.

export async function OPTIONS(req) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(req.headers.get("origin"), "POST,OPTIONS"),
  });
}

export async function POST(req) {
  const cors = corsHeaders(req.headers.get("origin"), "POST,OPTIONS");
  if (!integrationRateLimiter.check(`ip:${clientIp(req)}`).allowed)
    return Response.json({ error: "rate_limited" }, { status: 429, headers: cors });
  const auth = await authenticateBearer(req);
  if (!auth.token)
    return Response.json(
      { error: auth.error, detail: auth.detail }, { status: auth.status, headers: cors });
  if (!integrationRateLimiter.check(`token:${auth.token.id}`).allowed)
    return Response.json({ error: "rate_limited" }, { status: 429, headers: cors });

  const raw = await req.text().catch(() => "");
  if (new TextEncoder().encode(raw).length > MAX_PAYLOAD_BYTES)
    return Response.json({ error: "payload_too_large" }, { status: 413, headers: cors });
  let body = null;
  try { body = JSON.parse(raw); } catch { /* handled below */ }
  if (!body || typeof body !== "object")
    return Response.json({ error: "invalid_json" }, { status: 400, headers: cors });

  const { errors, value } = validateFollowupPayload(body);
  if (errors.length)
    return Response.json(
      { error: "validation_failed", errors }, { status: 422, headers: cors });

  const result = await pushFollowup(auth.token, value, new URL(req.url).origin);
  if (result.error)
    return Response.json(
      { error: result.error, detail: result.detail },
      { status: result.status, headers: cors });
  return Response.json(
    { action: result.action, issue: result.issue },
    { status: result.status, headers: cors });
}
