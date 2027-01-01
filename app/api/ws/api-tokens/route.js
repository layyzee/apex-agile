import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { isAdminRole } from "../../../../lib/roles";
import { writeAudit } from "../../../../lib/audit";
import {
  EXPIRY_CHOICES_DAYS, TOKEN_SCOPE, isValidScope, ensureIntegrationTables,
  generateToken, hashToken,
} from "../../../../lib/integrations";

export const dynamic = "force-dynamic";

// API tokens for external integrations (SpecForge push). Owner/admin only,
// signed-in session auth (these routes are same-origin; CORS/Bearer live
// on /api/integrations/*). The plaintext token is returned exactly once,
// in the POST response; only its SHA-256 hash is stored, and neither the
// token nor the hash is ever logged or returned by GET.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { "cache-control": "private, no-store" };

async function requireAdmin(req, workspaceId) {
  const user = await requireUser();
  if (!user) return { error: Response.json({ error: "unauthenticated" }, { status: 401 }) };
  if (!workspaceId) return { error: Response.json({ error: "workspace_id_required" }, { status: 400 }) };
  if (!UUID_RE.test(workspaceId))
    return { error: Response.json({ error: "invalid_workspace_id" }, { status: 400 }) };
  const role = await requireMembership(user.id, workspaceId);
  if (!isAdminRole(role))
    return { error: Response.json(
      { error: "forbidden", detail: "API tokens can only be managed by an owner/admin" },
      { status: 403 }) };
  return { user, role };
}

const publicToken = (r) => ({
  id: r.id, name: r.name, scope: r.scope, created_by: r.created_by,
  expires_at: r.expires_at, revoked_at: r.revoked_at,
  last_used_at: r.last_used_at, created_at: r.created_at,
});

export async function GET(req) {
  const workspaceId = new URL(req.url).searchParams.get("workspace_id") || "";
  const { error } = await requireAdmin(req, workspaceId);
  if (error) return error;
  await ensureIntegrationTables();
  const rows = await sql`
    select id, name, scope, created_by, expires_at, revoked_at, last_used_at, created_at
    from api_tokens where workspace_id = ${workspaceId}
    order by created_at desc limit 100`;
  return Response.json({ tokens: rows.map(publicToken) }, { headers: NO_STORE });
}

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const workspaceId = String(body.workspace_id || "");
  const { user, error } = await requireAdmin(req, workspaceId);
  if (error) return error;
  const name = String(body.name || "").trim().slice(0, 80);
  if (!name) return Response.json({ error: "name_required" }, { status: 400 });
  // Expiry is a required choice, capped at 365 days. There is no
  // never-expires option: a leaked token must die on its own.
  const days = Number(body.expires_in_days);
  if (!EXPIRY_CHOICES_DAYS.includes(days))
    return Response.json(
      { error: "invalid_expiry", detail: `expires_in_days must be one of ${EXPIRY_CHOICES_DAYS.join(", ")}` },
      { status: 400 });
  // One scope per token, chosen at creation: issues:create pushes work
  // in (SpecForge/IncidentOps); issues:read only reads the dependency
  // snapshot (Dependency Radar). A token never carries both.
  const scope = String(body.scope || TOKEN_SCOPE).trim();
  if (!isValidScope(scope))
    return Response.json(
      { error: "invalid_scope", detail: "scope must be issues:create or issues:read" },
      { status: 400 });
  await ensureIntegrationTables();
  const token = generateToken();
  const expiresAt = new Date(Date.now() + days * 86400_000).toISOString();
  const rows = await sql`
    insert into api_tokens (workspace_id, name, token_hash, scope, created_by, expires_at)
    values (${workspaceId}, ${name}, ${hashToken(token)}, ${scope}, ${user.id}, ${expiresAt})
    returning id, name, scope, created_by, expires_at, revoked_at, last_used_at, created_at`;
  await writeAudit(workspaceId, user.id, "api_token_created", "api_token", rows[0].id,
    { name, scope, expires_at: expiresAt });
  // Shown once: the caller must copy it now; it cannot be retrieved again.
  return Response.json(
    { token, api_token: publicToken(rows[0]) },
    { status: 201, headers: NO_STORE });
}

export async function DELETE(req) {
  const params = new URL(req.url).searchParams;
  const workspaceId = params.get("workspace_id") || "";
  const id = params.get("id") || "";
  const { user, error } = await requireAdmin(req, workspaceId);
  if (error) return error;
  if (!UUID_RE.test(id))
    return Response.json({ error: "invalid_token_id" }, { status: 400 });
  await ensureIntegrationTables();
  const rows = await sql`
    select id, name, revoked_at from api_tokens
    where id = ${id} and workspace_id = ${workspaceId} limit 1`;
  if (!rows[0]) return Response.json({ error: "token_not_found" }, { status: 404 });
  if (rows[0].revoked_at)
    return Response.json({ ok: true, already_revoked: true }, { headers: NO_STORE });
  await sql`update api_tokens set revoked_at = now() where id = ${id} and workspace_id = ${workspaceId}`;
  await writeAudit(workspaceId, user.id, "api_token_revoked", "api_token", id,
    { name: rows[0].name });
  return Response.json({ ok: true, revoked: true }, { headers: NO_STORE });
}
