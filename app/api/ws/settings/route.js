import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { canWrite, isAdminRole } from "../../../../lib/roles";
import { ensureP2Tables, getSettings, setSetting, getPlanUsage } from "../../../../lib/settings";
import { PLANS, PLAN_IDS, BILLING_NOTE } from "../../../../lib/plans";
import { sanitizeBillingProfile, sanitizeIntegrations, sanitizeOnboarding } from "../../../../lib/validate";
import { writeAudit } from "../../../../lib/audit";
export const dynamic = "force-dynamic";

// Workspace settings (plan / billing profile / integrations / onboarding).
// Canonical store is workspace_settings key-value jsonb (+ workspaces.plan);
// suite kinds github/slack/billing_profile also exist for settings cards.
//
// GET ?workspace_id=  any member; billing_profile only for owner/admin.
// PUT {workspace_id, plan?, billing_profile?, integrations?, onboarding?}
//   - plan / billing_profile / integrations: owner/admin only
//   - onboarding: any write role (viewer/guest read-only)
//   Plan selection records the label + soft limits only. Billing is not
//   connected: nothing is charged and no payment method is collected.

export async function GET(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const workspaceId = new URL(req.url).searchParams.get("workspace_id") || "";
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return Response.json({ error: "forbidden" }, { status: 403 });
  const [settings, { plan, usage, warnings }] = await Promise.all([
    getSettings(workspaceId), getPlanUsage(workspaceId),
  ]);
  return Response.json({
    plan, plans: Object.values(PLANS), usage, plan_warnings: warnings,
    billing_note: BILLING_NOTE,
    billing_profile: isAdminRole(role) ? settings.billing_profile || null : null,
    integrations: settings.integrations || null,
    onboarding: settings.onboarding || null,
  }, { headers: { "cache-control": "private, no-store" } });
}

async function update(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const workspaceId = String(body.workspace_id || "");
  if (!workspaceId) return Response.json({ error: "workspace_id_required" }, { status: 400 });
  const role = await requireMembership(user.id, workspaceId);
  if (!canWrite(role)) return Response.json({ error: "forbidden", detail: "viewer/guest roles are read-only" }, { status: 403 });
  const adminOnly = ["plan", "billing_profile", "integrations"].filter((k) => k in body);
  if (adminOnly.length && !isAdminRole(role))
    return Response.json({ error: "forbidden", detail: `${adminOnly.join(", ")} can only be changed by an owner/admin` }, { status: 403 });

  const updated = {};
  if ("plan" in body) {
    const planId = String(body.plan || "").toLowerCase();
    if (!PLAN_IDS.includes(planId))
      return Response.json({ error: "invalid_plan", detail: `plan must be one of ${PLAN_IDS.join(", ")}` }, { status: 400 });
    await ensureP2Tables();
    const before = await sql`select plan from workspaces where id = ${workspaceId} limit 1`;
    await sql`update workspaces set plan = ${planId} where id = ${workspaceId}`;
    updated.plan = planId;
    if ((before[0]?.plan || "free") !== planId)
      await writeAudit(workspaceId, user.id, "plan_changed", "workspace", workspaceId, { from: before[0]?.plan || "free", plan: planId, billing: "not_connected" });
  }
  if ("billing_profile" in body) {
    const { errors, value } = sanitizeBillingProfile(body.billing_profile || {});
    if (errors.length) return Response.json({ error: "invalid_billing_profile", errors }, { status: 400 });
    const prevBilling = (await getSettings(workspaceId)).billing_profile || {};
    updated.billing_profile = (await setSetting(workspaceId, "billing_profile", value, user.id)).value;
    if (JSON.stringify(prevBilling) !== JSON.stringify(value))
      await writeAudit(workspaceId, user.id, "billing_profile_updated", "workspace", workspaceId, { gstin_set: Boolean(value.gstin), fields: Object.keys(value).filter(k=>JSON.stringify(prevBilling[k]??"")!==JSON.stringify(value[k]??"")) });
  }
  if ("integrations" in body) {
    const { errors, value, note } = sanitizeIntegrations(body.integrations || {});
    if (errors.length) return Response.json({ error: "invalid_integrations", errors, detail: "Secrets/tokens/webhook URLs are not accepted; no secret store is configured." }, { status: 400 });
    // Merge per-section so saving GitHub does not wipe Slack config.
    const current = (await getSettings(workspaceId)).integrations || {};
    const merged = { ...current, ...value };
    updated.integrations = (await setSetting(workspaceId, "integrations", merged, user.id)).value;
    updated.integrations_note = note;
    if (JSON.stringify(current) !== JSON.stringify(merged))
      await writeAudit(workspaceId, user.id, "integrations_updated", "workspace", workspaceId, { sections: Object.keys(value).filter(k=>JSON.stringify(current[k]||{})!==JSON.stringify(merged[k]||{})) });
  }
  if ("onboarding" in body) {
    const { value } = sanitizeOnboarding(body.onboarding || {});
    updated.onboarding = (await setSetting(workspaceId, "onboarding", value, user.id)).value;
  }
  if (!Object.keys(updated).length)
    return Response.json({ error: "nothing_to_update", detail: "send plan, billing_profile, integrations and/or onboarding" }, { status: 400 });
  const { plan, usage, warnings } = await getPlanUsage(workspaceId);
  return Response.json({ ok: true, ...updated, plan, usage, plan_warnings: warnings, billing_note: BILLING_NOTE });
}
export const PUT = update;
export const PATCH = update;
