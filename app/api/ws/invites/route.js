import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { createHash, randomBytes } from "crypto";
export const dynamic = "force-dynamic";
// POST {workspace_id,email,role} -> invite link token (shown once). Owner/admin only.
export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const role = await requireMembership(user.id, String(body.workspace_id || ""));
  if (!["owner", "admin"].includes(role)) return Response.json({ error: "forbidden" }, { status: 403 });
  const email = String(body.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Response.json({ error: "valid_email_required" }, { status: 400 });
  const inviteRole = ["admin","scrum_master","developer","qa","viewer"].includes(body.role) ? body.role : "developer";
  const token = randomBytes(24).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await sql`insert into invitations (workspace_id, email, role, token_hash, expires_at)
            values (${body.workspace_id}, ${email}, ${inviteRole}, ${tokenHash}, now() + interval '7 days')`;
  return Response.json({ invite_url: `/login?invite=${token}`, email, role: inviteRole, expires_in_days: 7 }, { status: 201 });
}
// GET ?workspace_id= -> members + pending invites. Members only.
export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const workspaceId = new URL(req.url).searchParams.get("workspace_id") || "";
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  const members = await sql`select user_id, role, created_at from memberships where workspace_id = ${workspaceId} order by created_at`;
  const invites = await sql`select email, role, expires_at from invitations where workspace_id = ${workspaceId} and accepted_at is null and expires_at > now() order by created_at desc`;
  return Response.json({ members, invites });
}
