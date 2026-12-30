import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { INVITABLE_ROLES } from "../../../../lib/roles";
import { ensureP2Tables } from "../../../../lib/settings";
import { writeAudit } from "../../../../lib/audit";

export const dynamic = "force-dynamic";

// PATCH {workspace_id, user_id, role} -> change a member's role.
// Owner/admin only. Nobody can demote themselves, the workspace owner
// cannot be changed, and ownership cannot be granted through this route.
export async function PATCH(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const workspaceId = String(body.workspace_id || "");
  const targetUserId = String(body.user_id || "");
  const nextRole = INVITABLE_ROLES.includes(body.role)
    ? body.role : null;
  if (!workspaceId || !targetUserId || !nextRole)
    return Response.json({ error: "workspace_id_user_id_and_valid_role_required" }, { status: 400 });
  const actorRole = await requireMembership(user.id, workspaceId);
  if (!["owner", "admin"].includes(actorRole))
    return Response.json({ error: "forbidden" }, { status: 403 });
  if (targetUserId === user.id)
    return Response.json({ error: "cannot_change_own_role" }, { status: 400 });
  const targetRole = await requireMembership(targetUserId, workspaceId);
  if (!targetRole) return Response.json({ error: "member_not_found" }, { status: 404 });
  if (targetRole === "owner")
    return Response.json({ error: "cannot_change_owner_role" }, { status: 400 });
  await ensureP2Tables(); // guest role constraint on pre-P2 databases
  await sql`
    update memberships set role = ${nextRole}
    where workspace_id = ${workspaceId} and user_id = ${targetUserId}`;
  await writeAudit(workspaceId, user.id, "role_changed", "membership", targetUserId,
    { from: targetRole, to: nextRole });
  return Response.json({ ok: true, user_id: targetUserId, role: nextRole });
}
