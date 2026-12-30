import { requireUser, requireMembership } from "../../../../../lib/auth/require";
import { canWrite } from "../../../../../lib/roles";
import { previewImport } from "../../../../../lib/csv";
export const dynamic = "force-dynamic";

// POST /api/ws/import/preview {workspace_id, csv, mapping?}
// Dry-run for CSV / Jira-export import: detects columns (Summary, Issue
// Type, Story Points, ...), applies an optional field->header mapping
// override, and returns normalised preview rows + per-row errors.
// NOTHING is inserted. Write roles only (import is a write workflow);
// viewer/guest get 403, non-members 403.
const MAX_CSV_BYTES = 512 * 1024;

export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const workspaceId = String(body.workspace_id || "");
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  const csv = typeof body.csv === "string" ? body.csv : "";
  if (!csv.trim()) return Response.json({ error: "csv_required" }, { status: 400 });
  if (new TextEncoder().encode(csv).length > MAX_CSV_BYTES)
    return Response.json({ error: "csv_too_large", detail: `preview accepts at most ${MAX_CSV_BYTES / 1024} KB of CSV` }, { status: 413 });
  const result = previewImport(csv, { mapping: body.mapping || null });
  if (result.error) return Response.json({ error: result.error }, { status: 400 });
  return Response.json(result);
}
