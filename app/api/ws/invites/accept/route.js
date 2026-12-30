import { sql } from "../../../../../lib/neon";
import { requireUser } from "../../../../../lib/auth/require";
import { createHash } from "crypto";
import { ensureP2Tables } from "../../../../../lib/settings";
import { writeAudit } from "../../../../../lib/audit";
export const dynamic = "force-dynamic";
// POST {token} -> join workspace as invited role. Signed-in user, email must match invite.
export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const tokenHash = createHash("sha256").update(String(body.token || "")).digest("hex");
  const rows = await sql`select id, workspace_id, email, role from invitations
                         where token_hash = ${tokenHash} and accepted_at is null and expires_at > now() limit 1`;
  if (!rows[0]) return Response.json({ error: "invite_invalid_or_expired" }, { status: 404 });
  if (String(user.email || "").toLowerCase() !== rows[0].email)
    return Response.json({ error: "invite_email_mismatch" }, { status: 403 });
  await ensureP2Tables(); // guest membership constraint on pre-P2 databases
  await sql`insert into memberships (workspace_id, user_id, role) values (${rows[0].workspace_id}, ${user.id}, ${rows[0].role})
            on conflict (workspace_id, user_id) do nothing`;
  await sql`update invitations set accepted_at = now() where id = ${rows[0].id}`;
  await writeAudit(rows[0].workspace_id, user.id, "invite_accepted", "membership", user.id, { role: rows[0].role });
  return Response.json({ ok: true, workspace_id: rows[0].workspace_id, role: rows[0].role });
}
