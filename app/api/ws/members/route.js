import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";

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
  const nextRole = ["admin", "scrum_master", "developer", "qa", "viewer"].includes(body.role)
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
  await sql`
    update memberships set role = ${nextRole}
    where workspace_id = ${workspaceId} and user_id = ${targetUserId}`;
  await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id)
            values (${workspaceId}, ${user.id}, 'role_changed', 'membership', ${targetUserId})`;
  return Response.json({ ok: true, user_id: targetUserId, role: nextRole });
}
