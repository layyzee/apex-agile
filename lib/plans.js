// Plan catalogue + soft-limit accounting.
//
// IMPORTANT (honest billing): there is no payment provider connected and
// nothing in this codebase charges anyone. Prices below are the published
// INR/month list prices the UI may display; choosing a plan only records
// the workspace's plan label and its soft limits. Limits are warnings,
// never hard blocks — a workspace over a limit keeps working and the API
// returns `plan_warnings` so the UI can nudge, not lock people out.
export const PLANS = {
  free: {
    id: "free", name: "Free", priceInrMonthly: 0,
    limits: { members: 5, guests: 10, projects: 3, issues: 500, pages: 50, attachments: 50, suiteItems: 200 },
  },
  starter: {
    id: "starter", name: "Starter", priceInrMonthly: 299,
    limits: { members: 15, guests: 50, projects: 10, issues: 5000, pages: 500, attachments: 1000, suiteItems: 2000 },
  },
  growth: {
    id: "growth", name: "Growth", priceInrMonthly: 599,
    limits: { members: 50, guests: 200, projects: 50, issues: 25000, pages: 5000, attachments: 10000, suiteItems: 10000 },
  },
  business: {
    id: "business", name: "Business", priceInrMonthly: 999,
    limits: { members: 200, guests: 1000, projects: 200, issues: 100000, pages: 25000, attachments: 50000, suiteItems: 50000 },
  },
};
export const PLAN_IDS = Object.keys(PLANS);
export const getPlan = (id) => PLANS[String(id || "free").toLowerCase()] || PLANS.free;

// usage: {members, guests, projects, issues, pages, attachments, suiteItems}
// Returns one entry per metric at/near its limit (>=80% = "near",
// >=100% = "over"). Empty array means comfortably inside the plan.
export function planWarnings(planId, usage = {}) {
  const plan = getPlan(planId);
  const warnings = [];
  for (const [metric, limit] of Object.entries(plan.limits)) {
    const used = Number(usage[metric]);
    if (!Number.isFinite(used) || !limit) continue;
    const ratio = used / limit;
    if (ratio < 0.8) continue;
    warnings.push({
      metric, used, limit,
      level: ratio >= 1 ? "over" : "near",
      message: ratio >= 1
        ? `${metric} usage (${used}) is over the ${plan.name} plan limit (${limit}). Nothing is blocked; consider upgrading.`
        : `${metric} usage (${used}) is nearing the ${plan.name} plan limit (${limit}).`,
    });
  }
  return warnings;
}

export const BILLING_NOTE =
  "Billing is not connected: no payment method is collected and nothing is charged. Plan selection only records the plan and its soft limits.";
