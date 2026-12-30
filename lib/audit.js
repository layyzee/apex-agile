import { sql } from "./neon";

// Best-effort audit write: the user action must never fail because the
// audit insert did. Detail is capped so a caller can't bloat the log.
export async function writeAudit(workspaceId, actorUserId, action, entity, entityId, detail) {
  try {
    let detailJson = null;
    if (detail && typeof detail === "object") {
      const s = JSON.stringify(detail);
      detailJson = s.length <= 2000 ? s : JSON.stringify({ truncated: true });
    }
    await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id, detail)
              values (${workspaceId}, ${actorUserId || null}, ${action}, ${entity}, ${entityId || null},
                      ${detailJson}::jsonb)`;
  } catch (e) {
    console.error("audit write failed", action, e?.code || e?.message);
  }
}
