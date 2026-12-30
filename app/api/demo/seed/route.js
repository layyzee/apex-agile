import { createHash } from "crypto";
import { sql } from "../../../../lib/neon";
import { requireUser } from "../../../../lib/auth/require";
import { DEMO_EMAIL } from "../../../../lib/auth/shared";
import { ensureSuiteTable } from "../../../../lib/suite";
export const dynamic = "force-dynamic";
// Public demo seed/reset v4: five realistic projects, isolated to the demo
// account's own workspace. Never touches another user's workspace.
//
// Per project (team of 6-7, 2-week sprints, capacity ~48-56 pts):
//   4 completed sprints  15-18 issues, 82-95% of committed points done
//                        (1-3 spillover issues stay visible in the sprint)
//   1 active sprint      16-19 issues, 42-58 pts, project health varies
//                        (36-68% done, 0-2 blocked), day 8 of 14
//   1 planned sprint     75-85% of capacity, refined and estimated
//   backlog              38-55 issues; top ~40% refined + estimated,
//                        tail rough and unestimated (points 0)
// Every issue carries a status-transition history (suite kind
// "transition") so CFD / control-chart / velocity data is real, and
// created_at/updated_at agree with that history.
//
// Writes are bulk jsonb_to_recordset inserts with deterministic ids
// (derived from workspace + natural key) and ON CONFLICT DO NOTHING, so a
// reset is a handful of queries and two tabs seeding at once converge
// instead of duplicating. Marker demo_seeded_v4: a v2 workspace auto-
// upgrades on next demo boot (bootstrap flags demoNeedsSeed, client posts
// here once).
const DEMO_WORKSPACE_NAME = "Apex Demo — 5 projects";
const SEED_MARKER = "demo_seeded_v4"; // keep in sync with app/api/bootstrap
const PEOPLE = ["Priya Nair", "Arjun Mehta", "Sara Thomas", "Dev Patel", "Balaji Palani", "Meera Iyer", "Kavya Reddy"];
const PROJECTS = [
 {
  "key": "NW",
  "name": "Northwind Product",
  "category": "Product",
  "start": 12,
  "goals": [
   "Workspaces and invites",
   "Pages and search",
   "Quiet board, full keyboard model",
   "Onboarding and release notes",
   "Enterprise readiness"
  ],
  "epics": [
   "Collaboration",
   "Planning clarity",
   "Trust & admin"
  ],
  "components": [
   "Board",
   "Backlog",
   "Reports",
   "Admin"
  ],
  "titles": [
   "Workspace switcher in the top bar",
   "Invite members by email with a role",
   "Board columns respect WIP limits",
   "Fix drag ghost on Safari",
   "Sprint burndown from issue history",
   "Pages: docs beside the board",
   "Cmd+K search across issues and pages",
   "Viewer role is read-only everywhere",
   "CSV import from Jira exports",
   "Standup mode steps person by person",
   "De-chip the board cards",
   "Peek panel edits without leaving the board",
   "Keyboard model: C, /, ?, j/k",
   "Reports drill into filtered issues",
   "Velocity and CFD from the same data",
   "Admin invites enforce roles server-side",
   "Backlog bulk edit for planning",
   "Mobile board stacks, never scrolls sideways",
   "Sprint goal on the dashboard",
   "Notifications for mentions and moves",
   "Release notes page from done issues",
   "Onboarding checklist for new workspaces",
   "Saved filters per person",
   "Cycle time report",
   "Guest viewers for stakeholders",
   "Audit log for admin actions"
  ]
 },
 {
  "key": "MOB",
  "name": "Mobile App",
  "category": "Mobile",
  "start": 8,
  "goals": [
   "Stable sign-in",
   "Offline basics",
   "Faster board on phones",
   "Push and deep links",
   "Store release polish"
  ],
  "epics": [
   "Mobile foundations",
   "Engagement",
   "Release quality"
  ],
  "components": [
   "iOS",
   "Android",
   "Push",
   "Offline"
  ],
  "titles": [
   "Biometric sign-in with fallback PIN",
   "Fix token refresh loop on Android",
   "App icon and splash refresh",
   "Crash reporting with release tags",
   "Offline issue cache for board",
   "Queue edits while offline",
   "Sync conflict banner and retry",
   "Image attachment compression",
   "Board swipe between columns",
   "Pull to refresh without losing filters",
   "Push notification preferences",
   "Deep link opens issue peek",
   "Mention notifications open comments",
   "Background sync respects battery saver",
   "Fix keyboard covering comment box",
   "Tablet two-pane board layout",
   "Accessibility labels for card actions",
   "Reduce cold start below two seconds",
   "In-app release notes sheet",
   "Beta feedback shake gesture",
   "Store screenshots for phone and tablet",
   "Privacy labels audit for app stores",
   "Widget shows my open issues",
   "Watch companion for standup",
   "Offline search across cached issues",
   "Share issue to WhatsApp and mail"
  ]
 },
 {
  "key": "PLT",
  "name": "Platform & API",
  "category": "Platform",
  "start": 21,
  "goals": [
   "API foundations",
   "Reliability and limits",
   "Webhooks and integrations",
   "Performance at scale",
   "Developer experience"
  ],
  "epics": [
   "Core API",
   "Reliability",
   "Integrations"
  ],
  "components": [
   "API",
   "Auth",
   "Webhooks",
   "Database"
  ],
  "titles": [
   "Versioned REST API for issues",
   "API keys with scoped permissions",
   "Rate limit headers on every response",
   "Idempotency keys for issue create",
   "Pagination cursor for large backlogs",
   "Webhook delivery retries with backoff",
   "Webhook signing secret rotation",
   "Slack integration for sprint updates",
   "GitHub pull request linking",
   "Audit trail API for admins",
   "Database index for board queries",
   "Connection pool tuning for Neon",
   "Cache workspace membership checks",
   "Background job queue for imports",
   "Import progress events over SSE",
   "Fix N+1 query in reports endpoint",
   "Load test 500 concurrent boards",
   "Backup restore drill and runbook",
   "Feature flags for gradual rollout",
   "OpenAPI docs with examples",
   "SDK for JavaScript and Python",
   "Sandbox workspace for integrators",
   "Deprecation policy for API v1",
   "SLO dashboard for API latency",
   "Tenant isolation penetration test",
   "Data export in JSON and CSV"
  ]
 },
 {
  "key": "POR",
  "name": "Customer Portal",
  "category": "Customer experience",
  "start": 5,
  "goals": [
   "Self-service basics",
   "Billing clarity",
   "Support deflection",
   "Accessibility pass",
   "Personalisation"
  ],
  "epics": [
   "Self-service",
   "Billing",
   "Support"
  ],
  "components": [
   "Portal",
   "Billing",
   "Help centre",
   "Profile"
  ],
  "titles": [
   "Customer sign-in with magic link",
   "Profile and company details page",
   "Invoice list with PDF download",
   "Payment method update flow",
   "Usage meter with plan limits",
   "Help centre search with suggestions",
   "Ticket creation from portal",
   "Ticket status timeline for customers",
   "CSAT survey after resolution",
   "Knowledge base article feedback",
   "Fix invoice total rounding display",
   "Accessibility audit for portal forms",
   "Keyboard navigation for ticket list",
   "Email preferences centre",
   "Team member invite from portal",
   "Role permissions for billing admins",
   "Download data export for compliance",
   "Status page subscription by email",
   "Chat handoff with context summary",
   "Personalised home with open tickets",
   "Renewal reminder banners",
   "Trial extension request flow",
   "Localise portal for Hindi and Tamil",
   "Session timeout warning modal",
   "Fix Safari date picker in filters",
   "Onboarding tour for new customers"
  ]
 },
 {
  "key": "DAT",
  "name": "Data & Analytics",
  "category": "Data",
  "start": 3,
  "goals": [
   "Trusted metrics",
   "Sprint analytics",
   "Executive dashboards",
   "Forecasting",
   "Data quality"
  ],
  "epics": [
   "Metrics platform",
   "Insights",
   "Forecasting"
  ],
  "components": [
   "Pipeline",
   "Dashboards",
   "Forecast",
   "Quality"
  ],
  "titles": [
   "Define north-star metric catalogue",
   "Event schema for issue lifecycle",
   "Daily ETL from product database",
   "Data quality checks with alerts",
   "Velocity trend by team and project",
   "Burndown accuracy backtest",
   "CFD bottleneck detection",
   "Cycle time percentiles report",
   "Escaped defect rate by release",
   "Executive dashboard for delivery health",
   "Forecast sprint completion probability",
   "Monte Carlo delivery forecast",
   "Anomaly alerts for throughput drop",
   "Cohort retention for workspaces",
   "Funnel from signup to first sprint",
   "Experiment results dashboard",
   "Fix duplicate events in pipeline",
   "Backfill historical sprint snapshots",
   "Metric definitions in Pages",
   "Export charts to PNG and CSV",
   "Scheduled report email every Monday",
   "Customer health score v1",
   "Churn risk signals for admins",
   "Data lineage for key metrics",
   "Privacy review for analytics events",
   "Real-time board activity stream"
  ]
 }
];
// Per-project seed shape + title material. `titles` above (26/project) and
// `backlogTitles` here are the curated, visible work; completed-sprint
// history and the rough backlog tail are generated from features x
// templates so titles stay plausible without hand-writing ~145/project.
const EXTRA = {
  NW: { capacity: 54, backlog: 48, team: 7, plannedGoal: "Reliability and scale polish",
    features: ["board filters", "sprint planning", "backlog ordering", "the issue peek panel", "the pages editor", "workspace invites", "role permissions", "saved views", "standup mode", "release notes", "notifications", "search indexing", "CSV import", "the audit log", "keyboard shortcuts", "WIP limits", "dashboard widgets", "guest access"],
    backlogTitles: ["Two-way sync with calendar for sprint ceremonies", "Custom fields per project", "Issue templates for bugs and spikes", "Dependency map across projects", "Sprint capacity by person, not just points", "Retro board linked to the sprint", "Goal tracking at workspace level", "Public roadmap page from epics", "Slack standup reminders with board link", "Email-to-issue inbox", "Duplicate issue detection on create", "Time-in-status report per workflow", "Bulk move between projects", "Checklist inside issue peek", "Attachments with preview", "Mention autocomplete in comments", "Filter by epic on the board", "Print-friendly sprint report"] },
  MOB: { capacity: 50, backlog: 42, team: 6, plannedGoal: "Retention and delight",
    features: ["offline sync", "push notifications", "deep links", "biometric sign-in", "board swipe", "image attachments", "crash reporting", "app startup", "the tablet layout", "the comment composer", "widget refresh", "beta feedback", "the store listing", "background sync", "accessibility labels", "session handling"],
    backlogTitles: ["Offline comments queue with retry", "Face ID unlock for sensitive workspaces", "Haptic feedback on card move", "Home-screen widget for the sprint goal", "Share sheet: create issue from any app", "Voice note comments", "Dark mode polish for OLED", "Reduce app size below 40 MB", "In-app changelog with screenshots", "Tablet keyboard shortcuts", "Background upload for attachments", "Crash-free sessions dashboard", "Localised push copy", "Accessibility: larger tap targets", "Watch app: today's standup list", "QR code workspace join", "Data saver mode for slow networks", "Biometric lock after inactivity"] },
  PLT: { capacity: 56, backlog: 55, team: 7, plannedGoal: "Scale and developer trust",
    features: ["API pagination", "webhook retries", "API keys", "rate limiting", "the audit trail API", "import jobs", "connection pooling", "feature flags", "OpenAPI docs", "SDK clients", "tenant isolation", "data export", "SLO alerts", "cache invalidation", "background workers", "idempotency handling"],
    backlogTitles: ["GraphQL read API for reports", "Webhook event catalogue and versioning", "Per-tenant rate limit tiers", "API usage dashboard for admins", "Signed URLs for attachment download", "Event replay for failed webhooks", "Database read replica for reports", "Zero-downtime migration playbook", "Secrets rotation automation", "Load test in CI on every release", "Tenant data residency option", "Audit log streaming to SIEM", "SDK: Go client", "Sandbox reset API", "Feature flag targeting by workspace", "Idempotent bulk import endpoint", "API deprecation headers", "Chaos drill: kill a worker mid-import"] },
  POR: { capacity: 48, backlog: 38, team: 6, plannedGoal: "Growth and self-service depth",
    features: ["magic-link sign-in", "invoice downloads", "payment methods", "help centre search", "the ticket timeline", "CSAT surveys", "email preferences", "billing roles", "status subscriptions", "chat handoff", "renewal banners", "localisation", "session timeout", "the onboarding tour", "the usage meter", "data export"],
    backlogTitles: ["Saved payment methods with card expiry alerts", "Download all invoices as one ZIP", "Ticket deflection suggestions while typing", "Callback request from the help centre", "Two-factor authentication for billing admins", "Company hierarchy: parent and child accounts", "Usage alerts before plan limits", "In-portal product tours by role", "Accessibility statement and VPAT page", "Localise emails for Hindi and Tamil", "Churn save offer flow", "Referral programme landing page", "API tokens for customer integrations", "Status page history and postmortems", "Guided onboarding checklist v2", "Search across tickets and articles", "Dark mode for the portal", "Session activity log for customers"] },
  DAT: { capacity: 52, backlog: 45, team: 6, plannedGoal: "Forecasting you can act on",
    features: ["the metric catalogue", "the event schema", "the ETL pipeline", "data quality checks", "velocity reports", "CFD detection", "cycle time percentiles", "the executive dashboard", "the Monte Carlo forecast", "anomaly alerts", "cohort reports", "experiment results", "chart exports", "scheduled reports", "the health score", "lineage tracking"],
    backlogTitles: ["Forecast confidence intervals on the dashboard", "Team health survey analytics", "Throughput by issue type", "Blocked time report", "Scope creep detector per sprint", "Release predictability score", "Data warehouse connector for Snowflake", "Metric alerts in Slack", "A/B test guardrail metrics", "Customer segment delivery reports", "Historical backfill self-service", "Query builder for ad-hoc metrics", "Embed charts in Pages", "Weekly digest personalisation", "Defect leakage by component", "Capacity utilisation heatmap", "Sprint goal hit-rate trend", "Anomaly explanation with drill-down"] },
};
const TEMPLATES = [
  (f) => `Improve ${f}: empty, loading and error states`,
  (f) => `Harden ${f} permissions`,
  (f) => `Add analytics events for ${f}`,
  (f) => `Fix ${f} edge cases from support reports`,
  (f) => `Speed up ${f} for large accounts`,
  (f) => `Accessibility pass for ${f}`,
  (f) => `Document ${f} for admins`,
  (f) => `Bulk actions for ${f}`,
  (f) => `Notify watchers when ${f} changes`,
  (f) => `Export ${f} data to CSV`,
  (f) => `Onboarding hints for ${f}`,
  (f) => `Audit trail for ${f} changes`,
  (f) => `Empty-state copy and recovery for ${f}`,
  (f) => `Keyboard flow for ${f}`,
  (f) => `Loading skeleton that matches ${f}`,
  (f) => `Error message rewrite for ${f}`,
  (f) => `Mobile layout check for ${f}`,
  (f) => `Search and filter polish for ${f}`,
  (f) => `Permission check before ${f} actions`,
  (f) => `Undo support for ${f}`,
  (f) => `Telemetry dashboard for ${f}`,
  (f) => `Help article: getting started with ${f}`,
  (f) => `Refactor ${f} state handling`,
  (f) => `Regression tests around ${f}`,
];
// [startDaysAgo, endDaysAgo] per sprint: 4 completed, active (day 8/14), planned.
const SPRINT_WINDOWS = [[63, 50], [49, 36], [35, 22], [21, 8], [7, -6], [-7, -20]];
const COMPLETION_TARGETS = [88, 92, 85, 95, 90, 83, 93, 86]; // % of points done
const PLANNED_FILL = [0.78, 0.82, 0.75, 0.85, 0.8]; // of capacity, by project
const FIB = [1, 2, 3, 5, 8];
const DAY_MS = 86400000;

/* ---------- deterministic helpers ---------- */
function hashInt(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seedStr) {
  let a = hashInt(seedStr);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];
function shuffle(rand, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// Stable uuid per (workspace, natural key): reseeds and concurrent seeds
// insert the same rows, so ON CONFLICT DO NOTHING makes them idempotent.
function detId(wsId, natural) {
  const hex = createHash("sha256").update(`${wsId}:${natural}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
const isoDaysAgo = (now, days) => new Date(now - days * DAY_MS).toISOString();
const dateDaysAgo = (now, days) => isoDaysAgo(now, days).slice(0, 10);

// n point values (fib) summing to target (hill-climb single fib steps;
// lands exact unless every step overshoots, then within 1).
function pointsFor(rand, n, target) {
  const pts = Array.from({ length: n }, () => pick(rand, [2, 3, 3, 5, 5, 2, 3, 8, 1, 5]));
  const sum = () => pts.reduce((a, b) => a + b, 0);
  for (let guard = 0; guard < 300 && sum() !== target; guard++) {
    const i = Math.floor(rand() * n);
    const idx = FIB.indexOf(pts[i]);
    const step = sum() < target ? FIB[idx + 1] : FIB[idx - 1];
    if (!step) continue;
    const nextSum = sum() - pts[i] + step;
    if (Math.abs(nextSum - target) < Math.abs(sum() - target)) pts[i] = step;
  }
  return pts;
}
// Subset of indices (size 1..maxSize) whose points leave done% closest to
// targetPct, constrained to 82-95% done. Used for completed-sprint spill.
function spillSubset(pts, targetPct) {
  const total = pts.reduce((a, b) => a + b, 0);
  let best = null;
  const consider = (idxs) => {
    const spill = idxs.reduce((a, i) => a + pts[i], 0);
    const donePct = ((total - spill) / total) * 100;
    if (donePct < 82 || donePct > 95) return;
    const score = Math.abs(donePct - targetPct);
    if (!best || score < best.score) best = { idxs, score };
  };
  for (let i = 0; i < pts.length; i++) consider([i]);
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) consider([i, j]);
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++)
      for (let k = j + 1; k < pts.length; k++) consider([i, j, k]);
  return new Set(best ? best.idxs : []);
}
// Done-set for the active sprint: exact issue count, points closest to
// the project's health target. This keeps To do populated instead of
// greedily completing every small card.
function doneSubset(rand, pts, doneCount, targetPct) {
  const total = pts.reduce((a, b) => a + b, 0);
  const target = total * targetPct;
  let best = null;
  const chosen = [];
  function visit(start) {
    if (chosen.length === doneCount) {
      const donePts = chosen.reduce((a, i) => a + pts[i], 0);
      const score = Math.abs(donePts - target);
      if (!best || score < best.score) best = { idxs: [...chosen], score };
      return;
    }
    if (start >= pts.length || chosen.length + (pts.length - start) < doneCount) return;
    chosen.push(start); visit(start + 1); chosen.pop();
    visit(start + 1);
  }
  visit(0);
  return new Set(best ? best.idxs : []);
}

/* ---------- data generation (pure; no queries) ---------- */
function generate(user, ws, now) {
  const projects = [], epics = [], sprints = [], issues = [], pages = [], suite = [];
  const usedTitles = new Set(PROJECTS.flatMap((proj) => [...proj.titles, ...EXTRA[proj.key].backlogTitles]));
  const stats = [];

  PROJECTS.forEach((p, pi) => {
    const extra = EXTRA[p.key];
    const rand = rng(`apex-demo-v4:${p.key}`);
    const team = Array.from({ length: extra.team }, (_, i) => PEOPLE[(pi + i) % PEOPLE.length]);
    const projectId = detId(ws.id, `project:${p.key}`);
    projects.push({ id: projectId, workspace_id: ws.id, key: p.key, name: p.name, lead_user_id: user.id });
    const epicIds = p.epics.map((title, ei) => {
      const id = detId(ws.id, `epic:${p.key}:${title}`);
      epics.push({ id, workspace_id: ws.id, project_id: projectId, title, color: ["#5E6AD2", "#067647", "#b54708"][ei % 3] });
      return id;
    });
    const goals = [...p.goals, extra.plannedGoal];
    const sprintIds = SPRINT_WINDOWS.map(([startAgo, endAgo], si) => {
      const id = detId(ws.id, `sprint:${p.key}:${si}`);
      sprints.push({
        id, workspace_id: ws.id, project_id: projectId,
        name: `Sprint ${p.start + si}`, goal: goals[si],
        state: si < 4 ? "completed" : si === 4 ? "active" : "planned",
        starts_on: dateDaysAgo(now, startAgo), ends_on: dateDaysAgo(now, endAgo),
      });
      return id;
    });

    // Title allocation: curated titles on the visible surfaces (active,
    // planned, top of backlog); generated titles fill completed history
    // and the rough backlog tail.
    const generated = shuffle(rand,
      extra.features.flatMap((f) => TEMPLATES.map((t) => t(f))))
      .filter((t) => !p.titles.includes(t) && !extra.backlogTitles.includes(t));
    let genIdx = 0;
    const titleVariants = ["for client workspaces", "for large teams", "in dark mode", "on slow networks", "for guest viewers", "with keyboard access", "for audit review", "in the mobile view"];
    const nextGenerated = () => {
      for (let guard = 0; guard < generated.length * 3; guard++) {
        const base = generated[genIdx++ % generated.length];
        const cycle = Math.floor((genIdx - 1) / generated.length);
        const title = cycle === 0 ? base : `${base} ${titleVariants[(cycle - 1) % titleVariants.length]}`;
        if (!usedTitles.has(title)) { usedTitles.add(title); return title; }
      }
      const title = `${p.name} improvement ${usedTitles.size + 1}`;
      usedTitles.add(title); return title;
    };
    const activeTitles = p.titles.slice(8, 24);
    const plannedTitles = [...p.titles.slice(24), ...extra.backlogTitles.slice(0, 12)];
    const backlogTopTitles = extra.backlogTitles.slice(12);

    let seq = 0;
    const idByTitle = {};
    const projectStat = { key: p.key, name: p.name, team: team.length, capacity: extra.capacity, sprints: [], backlog: null, issues: 0 };

    function addIssue({ title, sprintIdx, status, points, priority, type, assignee, refined, createdDaysAgo, chain }) {
      seq += 1;
      const key = `${p.key}-${100 + seq}`;
      const id = detId(ws.id, `issue:${key}`);
      idByTitle[title] = id;
      const epic = p.epics[seq % p.epics.length];
      const component = p.components[seq % p.components.length];
      const labels = refined
        ? [p.category, component, epic, `assignee:${assignee}`]
        : [p.category, component, epic, "assignee:Unassigned"];
      const desc = !refined
        ? "Rough idea captured from planning. Needs refinement: problem, scope and acceptance criteria before it can be estimated."
        : type === "bug"
          ? `Reported against ${component}. Reproduce, fix, and add a regression check.\n\nAcceptance: the reported case passes, no similar case regresses, and support can close the loop with the reporter.`
          : `Category: ${p.category} · Component: ${component} · Epic: ${epic}\n\nAcceptance: works for the ${p.name} team, is covered in demo reports, and can be drilled into from the board.`;
      const events = chain; // [{from,to,daysAgo}] newest last
      issues.push({
        id, workspace_id: ws.id, project_id: projectId,
        sprint_id: sprintIdx === null ? null : sprintIds[sprintIdx],
        epic_id: epicIds[seq % epicIds.length], key, title, description: desc,
        type, status, priority, points, blocked: false, labels,
        reporter_user_id: user.id, assignee_user_id: user.id,
        created_at: isoDaysAgo(now, createdDaysAgo),
        updated_at: isoDaysAgo(now, events[events.length - 1].daysAgo),
      });
      events.forEach((ev, ei) => {
        suite.push({
          id: detId(ws.id, `transition:${key}:${ei}`), workspace_id: ws.id,
          kind: "transition",
          data: {
            issueId: id, issueKey: key, projectKey: p.key, projectId,
            sprintId: sprintIdx === null ? null : sprintIds[sprintIdx],
            from: ev.from, to: ev.to, at: isoDaysAgo(now, ev.daysAgo),
            points, actor: assignee === "Unassigned" ? "Demo User" : assignee,
          },
          created_by: user.id,
          created_at: isoDaysAgo(now, ev.daysAgo), updated_at: isoDaysAgo(now, ev.daysAgo),
        });
      });
      projectStat.issues += 1;
      return issues[issues.length - 1];
    }

    // Transition chain for an issue ending in `status`. daysAgo decreases
    // along the chain; sprint windows anchor the work inside the sprint.
    function chainFor(status, sprintIdx, createdDaysAgo) {
      const chain = [{ from: null, to: "todo", daysAgo: createdDaysAgo }];
      if (sprintIdx === null || status === "todo" && sprintIdx >= 4) return chain;
      const [startAgo, endAgo] = SPRINT_WINDOWS[sprintIdx];
      const started = Math.max(0.3, startAgo - rand() * 4);
      if (status === "todo") { // spillover carried out of a completed sprint
        chain.push({ from: "todo", to: "in_progress", daysAgo: started });
        chain.push({ from: "in_progress", to: "todo", daysAgo: Math.max(0.2, endAgo + rand()) });
        return chain;
      }
      chain.push({ from: "todo", to: "in_progress", daysAgo: started });
      if (status === "in_progress") return chain;
      if (status === "in_review") {
        // Completed-sprint spill sits in review at sprint end; active
        // review started a day or few after work began.
        const reviewAt = sprintIdx < 4
          ? Math.max(0.3, endAgo + rand() * 2)
          : Math.max(0.5, started - 1 - rand() * 3);
        chain.push({ from: "in_progress", to: "in_review", daysAgo: Math.min(reviewAt, started - 0.3) });
        return chain;
      }
      // done: spread completions across the sprint (active: last week).
      const doneAt = sprintIdx === 4
        ? rand() * Math.max(0.5, Math.min(6, started - 1))
        : Math.max(0.2, endAgo + rand() * 3);
      const reviewAt = Math.min(started - 0.3, doneAt + 0.3 + rand() * 2);
      chain.push({ from: "in_progress", to: "in_review", daysAgo: Math.max(reviewAt, doneAt + 0.15) });
      chain.push({ from: "in_review", to: "done", daysAgo: doneAt });
      return chain;
    }
    const typeFor = () => { const r = rand(); return r < 0.55 ? "story" : r < 0.85 ? "task" : "bug"; };
    const priorityFor = (type, status) =>
      status === "done" ? pick(rand, ["medium", "medium", "high", "low"])
        : type === "bug" ? pick(rand, ["high", "high", "medium", "critical"])
          : pick(rand, ["high", "medium", "medium", "low"]);

    // --- 4 completed sprints ---
    for (let si = 0; si < 4; si++) {
      const n = 15 + ((pi + si) % 4); // 15-18
      const pts = pointsFor(rand, n, extra.capacity + ((pi + si) % 5) - 2);
      const spill = spillSubset(pts, COMPLETION_TARGETS[(pi * 2 + si) % COMPLETION_TARGETS.length]);
      const [startAgo] = SPRINT_WINDOWS[si];
      let spillSeen = 0;
      pts.forEach((points, i) => {
        const isSpill = spill.has(i);
        const status = !isSpill ? "done" : (spillSeen++ === 0 ? "in_review" : "todo");
        const type = typeFor();
        const createdDaysAgo = startAgo + 3 + rand() * 18;
        addIssue({
          title: nextGenerated(), sprintIdx: si, status, points,
          priority: priorityFor(type, status), type,
          assignee: team[Math.floor(rand() * team.length)], refined: true,
          createdDaysAgo, chain: chainFor(status, si, createdDaysAgo),
        });
      });
      const committed = pts.reduce((a, b) => a + b, 0);
      const donePts = pts.reduce((a, v, i) => a + (spill.has(i) ? 0 : v), 0);
      projectStat.sprints.push({
        name: `Sprint ${p.start + si}`, state: "completed", issues: n,
        committed, done: donePts, completionPct: Math.round((donePts / committed) * 100),
      });
    }

    // --- active sprint: ~50% of points done, exactly 1 blocked ---
    {
      const profiles = [
        { n: 18, target: 54, doneCount: 7, donePct: 0.50, progress: 4, review: 2, blocked: 1 },
        { n: 17, target: 48, doneCount: 8, donePct: 0.65, progress: 3, review: 2, blocked: 0 },
        { n: 19, target: 56, doneCount: 6, donePct: 0.39, progress: 5, review: 3, blocked: 2 },
        { n: 16, target: 44, doneCount: 7, donePct: 0.59, progress: 3, review: 2, blocked: 0 },
        { n: 18, target: 50, doneCount: 5, donePct: 0.36, progress: 4, review: 3, blocked: 1 },
      ];
      const profile = profiles[pi];
      const n = profile.n;
      const pts = pointsFor(rand, n, profile.target);
      const done = doneSubset(rand, pts, profile.doneCount, profile.donePct);
      const rest = shuffle(rand, pts.map((_, i) => i).filter((i) => !done.has(i)));
      const inProgress = new Set(rest.slice(0, profile.progress));
      const inReview = new Set(rest.slice(profile.progress, profile.progress + profile.review));
      let blockedAssigned = 0;
      pts.forEach((points, i) => {
        const status = done.has(i) ? "done"
          : inProgress.has(i) ? "in_progress"
            : inReview.has(i) ? "in_review" : "todo";
        const type = typeFor();
        const createdDaysAgo = 10 + rand() * 16;
        const issue = addIssue({
          title: activeTitles[i] || nextGenerated(), sprintIdx: 4, status, points,
          priority: priorityFor(type, status), type,
          assignee: team[Math.floor(rand() * team.length)], refined: true,
          createdDaysAgo, chain: chainFor(status, 4, createdDaysAgo),
        });
        if (status === "in_progress" && blockedAssigned < profile.blocked) {
          issue.blocked = true;
          issue.priority = blockedAssigned === 0 ? "critical" : "high";
          blockedAssigned += 1;
        }
      });
      const committed = pts.reduce((a, b) => a + b, 0);
      const donePts = pts.reduce((a, v, i) => a + (done.has(i) ? v : 0), 0);
      projectStat.sprints.push({
        name: `Sprint ${p.start + 4}`, state: "active", issues: n, committed,
        done: donePts, completionPct: Math.round((donePts / committed) * 100), blocked: profile.blocked,
        statuses: { todo: n - done.size - inProgress.size - inReview.size, inProgress: inProgress.size, inReview: inReview.size, done: done.size },
      });
    }

    // --- planned sprint: 75-85% of capacity ---
    {
      const n = 13 + (pi % 3); // 13-15
      const target = Math.round(extra.capacity * PLANNED_FILL[pi]);
      const pts = pointsFor(rand, n, target);
      pts.forEach((points, i) => {
        const type = typeFor();
        const createdDaysAgo = 4 + rand() * 20;
        addIssue({
          title: plannedTitles[i] || nextGenerated(), sprintIdx: 5, status: "todo", points,
          priority: priorityFor(type, "todo"), type,
          assignee: rand() < 0.7 ? team[Math.floor(rand() * team.length)] : "Unassigned",
          refined: true, createdDaysAgo, chain: chainFor("todo", 5, createdDaysAgo),
        });
      });
      const committed = pts.reduce((a, b) => a + b, 0);
      projectStat.sprints.push({
        name: `Sprint ${p.start + 5}`, state: "planned", issues: n, committed,
        done: 0, capacityPct: Math.round((committed / extra.capacity) * 100),
      });
    }

    // --- backlog: refined top, rough unestimated tail ---
    {
      const total = extra.backlog;
      const refinedCount = Math.ceil(total * 0.4);
      for (let i = 0; i < total; i++) {
        const refined = i < refinedCount;
        const type = typeFor();
        // Top of backlog is the oldest, groomed work; the tail is newer
        // rough captures. (Bootstrap returns newest first and the client
        // orders oldest-first, so this ordering is the backlog order.)
        const createdDaysAgo = refined
          ? 46 - (i / Math.max(1, refinedCount)) * 18 + rand() * 2
          : 20 - ((i - refinedCount) / Math.max(1, total - refinedCount)) * 17 + rand();
        addIssue({
          title: refined ? (backlogTopTitles[i] || nextGenerated()) : nextGenerated(),
          sprintIdx: null, status: "todo",
          points: refined ? pick(rand, [2, 3, 3, 5, 5, 8]) : 0,
          priority: refined ? pick(rand, ["high", "medium", "medium"]) : pick(rand, ["low", "medium", "low"]),
          type,
          assignee: refined && rand() < 0.5 ? team[Math.floor(rand() * team.length)] : "Unassigned",
          refined, createdDaysAgo,
          chain: [{ from: null, to: "todo", daysAgo: createdDaysAgo }],
        });
      }
      projectStat.backlog = { total, refined: refinedCount, unestimated: total - refinedCount };
    }

    // --- pages + suite fixtures (same shape as v2) ---
    const activePageTitles = activeTitles.slice(0, 3);
    const pageRows = [
      [`${p.name} — Sprint ${p.start + 4} plan`, `Goal: ${goals[4]}.\n\nFocus: ${activePageTitles.join("; ")}.\n\nRisks and dependencies are reviewed in standup; blocked work is visible on the board and in Triage.`, activePageTitles, 6],
      [`${p.name} — how we work`, `Categories: ${p.category}. Components: ${p.components.join(", ")}. Epics: ${p.epics.join(", ")}.\n\nBacklog is ordered by customer impact, then risk. The top of the backlog is refined and estimated; the tail is rough ideas awaiting refinement. Reports must drill into issues, never theatre.`, [], 30],
      [`${p.name} — retro Sprint ${p.start + 3}`, `Went well: ${goals[3]} shipped with predictable velocity.\n\nTo improve: keep WIP low, surface blockers earlier, and protect the sprint goal from scope creep.`, [], 9],
    ];
    for (const [title, body, linkedTitles, daysAgo] of pageRows) {
      pages.push({
        id: detId(ws.id, `page:${title}`), workspace_id: ws.id, title, body,
        linked_issue_ids: linkedTitles.map((t) => idByTitle[t]).filter(Boolean),
        author: "Demo User", project_key: p.key,
        created_at: isoDaysAgo(now, daysAgo + 5), updated_at: isoDaysAgo(now, daysAgo),
      });
    }
    const suiteRows = [
      ["service", { title: `${p.name}: access request for new joiner`, requester: "People Ops", status: "open", priority: "high", sla: "8h", projectKey: p.key, projectName: p.name, category: "Access" }],
      ["service", { title: `${p.name}: production data correction`, requester: "Support", status: "in_progress", priority: "medium", sla: "24h", projectKey: p.key, projectName: p.name, category: "Data" }],
      ["service", { title: `${p.name}: licence renewal approval`, requester: "Finance", status: "resolved", priority: "low", sla: "72h", projectKey: p.key, projectName: p.name, category: "Billing" }],
      ["incident", { title: `${p.name} latency spike`, severity: pi % 2 ? "SEV3" : "SEV2", status: "investigating", owner: team[0], projectKey: p.key, projectName: p.name }],
      ["incident", { title: `${p.name} failed deployment rollback`, severity: "SEV3", status: "resolved", owner: team[2 % team.length], projectKey: p.key, projectName: p.name }],
      ["automation", { name: `${p.key} urgent work gets flagged`, when: "issue_created", ifField: "priority", ifValue: "critical", thenAction: "set_blocked", thenValue: "", enabled: true, projectKey: p.key, projectName: p.name }],
      ["automation", { name: `${p.key} done work is logged`, when: "issue_transitioned", ifField: "status", ifValue: "done", thenAction: "add_comment", thenValue: "Completed — check release notes", enabled: true, projectKey: p.key, projectName: p.name }],
      ["workflow", { name: `${p.name} workflow`, statuses: pi === 1 ? ["To do", "In progress", "In review", "In QA", "Done"] : ["To do", "In progress", "In review", "Done"], projectKey: p.key, projectName: p.name }],
      ["issue_type", { name: "Spike", icon: "◆", color: "#5E6AD2", projectKey: p.key, projectName: p.name }],
      ["issue_type", { name: pi === 3 ? "Support request" : "Enhancement", icon: "●", color: "#067647", projectKey: p.key, projectName: p.name }],
      ["automation_log", { ruleName: `${p.key} done work is logged`, event: "issue_transitioned", issueKey: `${p.key}-113`, result: "comment noted: Completed — check release notes", at: isoDaysAgo(now, pi + 1), projectKey: p.key, projectName: p.name }],
    ];
    suiteRows.forEach(([kind, data], i) => {
      suite.push({
        id: detId(ws.id, `suite:${p.key}:${kind}:${i}`), workspace_id: ws.id, kind, data,
        created_by: user.id,
        created_at: isoDaysAgo(now, 12 - (i % 10)), updated_at: isoDaysAgo(now, i % 7),
      });
    });
    stats.push(projectStat);
  });

  return { projects, epics, sprints, issues, pages, suite, stats };
}

/* ---------- persistence: bulk inserts, few queries ---------- */
async function ensureTables() {
  await ensureSuiteTable();
  await sql`create table if not exists workspace_pages (id text primary key, workspace_id text not null, title text not null, body text not null default '', linked_issue_ids jsonb not null default '[]'::jsonb, author text, created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
  await sql`alter table workspace_pages add column if not exists project_key text`;
  await sql`create table if not exists epics (id uuid primary key default gen_random_uuid(), workspace_id uuid not null, project_id uuid not null, title text not null, color text, created_at timestamptz not null default now())`;
}
const chunks = (rows, size = 400) => {
  const out = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
};
async function insertAll(data) {
  await sql`insert into projects (id, workspace_id, key, name, lead_user_id)
    select id, workspace_id, key, name, lead_user_id
    from jsonb_to_recordset(${JSON.stringify(data.projects)}::jsonb)
      as x(id uuid, workspace_id uuid, key text, name text, lead_user_id text)
    on conflict do nothing`;
  await Promise.all([
    sql`insert into epics (id, workspace_id, project_id, title, color)
      select id, workspace_id, project_id, title, color
      from jsonb_to_recordset(${JSON.stringify(data.epics)}::jsonb)
        as x(id uuid, workspace_id uuid, project_id uuid, title text, color text)
      on conflict do nothing`,
    sql`insert into sprints (id, workspace_id, project_id, name, goal, state, starts_on, ends_on)
      select id, workspace_id, project_id, name, goal, state, starts_on, ends_on
      from jsonb_to_recordset(${JSON.stringify(data.sprints)}::jsonb)
        as x(id uuid, workspace_id uuid, project_id uuid, name text, goal text, state text, starts_on date, ends_on date)
      on conflict do nothing`,
  ]);
  for (const chunk of chunks(data.issues)) {
    await sql`insert into issues (id, workspace_id, project_id, sprint_id, epic_id, key, title, description, type, status, priority, points, blocked, labels, reporter_user_id, assignee_user_id, created_at, updated_at)
      select id, workspace_id, project_id, sprint_id, epic_id, key, title, description, type, status, priority, points, blocked, labels, reporter_user_id, assignee_user_id, created_at, updated_at
      from jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb)
        as x(id uuid, workspace_id uuid, project_id uuid, sprint_id uuid, epic_id uuid, key text, title text, description text, type text, status text, priority text, points int, blocked boolean, labels text[], reporter_user_id text, assignee_user_id text, created_at timestamptz, updated_at timestamptz)
      on conflict do nothing`;
  }
  await Promise.all([
    sql`insert into workspace_pages (id, workspace_id, title, body, linked_issue_ids, author, project_key, created_at, updated_at)
      select id, workspace_id, title, body, linked_issue_ids, author, project_key, created_at, updated_at
      from jsonb_to_recordset(${JSON.stringify(data.pages)}::jsonb)
        as x(id text, workspace_id text, title text, body text, linked_issue_ids jsonb, author text, project_key text, created_at timestamptz, updated_at timestamptz)
      on conflict do nothing`,
    ...chunks(data.suite, 500).map((chunk) => sql`
      insert into workspace_suite_items (id, workspace_id, kind, data, created_by, created_at, updated_at)
      select id, workspace_id, kind, data, created_by, created_at, updated_at
      from jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb)
        as x(id text, workspace_id text, kind text, data jsonb, created_by text, created_at timestamptz, updated_at timestamptz)
      on conflict do nothing`),
  ]);
}
async function clearDemo(ws) {
  await ensureTables();
  // Child tables first (FK order); each delete is one query.
  await sql`delete from workspace_suite_items where workspace_id=${ws.id}`;
  await sql`delete from workspace_pages where workspace_id=${ws.id}`;
  await sql`delete from issues where workspace_id=${ws.id}`;
  await sql`delete from sprints where workspace_id=${ws.id}`;
  await sql`delete from epics where workspace_id=${ws.id}`;
  await sql`delete from projects where workspace_id=${ws.id}`;
  await sql`delete from audit_log where workspace_id=${ws.id} and action like 'demo_seeded%'`;
}
async function counts(ws) {
  const rows = await sql`
    select
      (select count(*)::int from projects where workspace_id=${ws.id}) as projects,
      (select count(*)::int from issues where workspace_id=${ws.id}) as issues,
      (select count(*)::int from issues where workspace_id=${ws.id} and sprint_id is null) as backlog,
      (select count(*)::int from sprints where workspace_id=${ws.id}) as sprints,
      (select count(*)::int from workspace_pages where workspace_id=${ws.id}) as pages,
      (select count(*)::int from workspace_suite_items where workspace_id=${ws.id} and kind <> 'transition') as suite,
      (select count(*)::int from workspace_suite_items where workspace_id=${ws.id} and kind = 'transition') as transitions`;
  return rows[0];
}
async function ensureDemoWorkspace(user) {
  const mine = await sql`select w.id,w.name,w.slug,m.role from memberships m join workspaces w on w.id=m.workspace_id where m.user_id=${user.id} order by w.created_at`;
  let ws = mine.find((w) => String(w.slug || "").startsWith("apex-demo")) || mine[0];
  if (!ws) {
    const wsId = crypto.randomUUID();
    const slug = `apex-demo-${wsId.slice(0, 8)}`;
    await sql`insert into workspaces (id,name,slug,created_by) values (${wsId},${DEMO_WORKSPACE_NAME},${slug},${user.id})`;
    await sql`insert into memberships (workspace_id,user_id,role) values (${wsId},${user.id},'admin')`;
    ws = { id: wsId, name: DEMO_WORKSPACE_NAME, slug, role: "admin" };
  }
  const slug = `apex-demo-${String(ws.id).slice(0, 8)}`;
  if (ws.name !== DEMO_WORKSPACE_NAME || ws.slug !== slug) {
    await sql`update workspaces set name=${DEMO_WORKSPACE_NAME}, slug=${slug} where id=${ws.id}`;
  }
  if (ws.role !== "admin") {
    await sql`update memberships set role='admin' where workspace_id=${ws.id} and user_id=${user.id}`;
  }
  return ws;
}

export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (String(user.email || "").trim().toLowerCase() !== DEMO_EMAIL) {
    return Response.json({ error: "demo_only", detail: "Demo seeding is only available to the public demo account." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const reset = body?.reset === true;
  const ws = await ensureDemoWorkspace(user);
  const seeded = await sql`select count(*)::int as n from audit_log where workspace_id=${ws.id} and action=${SEED_MARKER}`;
  if (seeded[0].n > 0 && !reset) {
    return Response.json({ ok: true, seeded: 0, reason: "already_seeded", seedVersion: 4, workspace_id: ws.id, role: "admin", ...(await counts(ws)) });
  }
  if (reset) {
    const recent = await sql`select count(*)::int as n from audit_log where workspace_id=${ws.id} and action='demo_reset' and created_at>now()-interval '60 seconds'`;
    if (recent[0].n > 0) return Response.json({ error: "rate_limited", detail: "Demo was just reset. Wait a minute and try again." }, { status: 429 });
    await sql`insert into audit_log (workspace_id,actor_user_id,action,entity,entity_id) values (${ws.id},${user.id},'demo_reset','workspace',${ws.id})`;
  }
  const t0 = Date.now();
  await clearDemo(ws);
  const data = generate(user, ws, Date.now());
  await insertAll(data);
  await sql`insert into audit_log (workspace_id,actor_user_id,action,entity,entity_id)
            select ${ws.id},${user.id},${SEED_MARKER},'workspace',${ws.id}
            where not exists (select 1 from audit_log where workspace_id=${ws.id} and action=${SEED_MARKER})`;
  const totals = await counts(ws);
  return Response.json({
    ok: true, seeded: totals.issues, seedVersion: 4, ...totals,
    workspace_id: ws.id, role: "admin", reset, upgraded: !reset,
    seedMs: Date.now() - t0, stats: data.stats,
  }, { status: 201 });
}
