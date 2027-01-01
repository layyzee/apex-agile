import { sql } from "../../../lib/neon";
import { requireUser } from "../../../lib/auth/require";
import { isDemoEmail } from "../../../lib/auth/shared";
import { canWrite, isAdminRole } from "../../../lib/roles";
import { getPlanUsage, getSettings } from "../../../lib/settings";
import { BILLING_NOTE } from "../../../lib/plans";

export const dynamic = "force-dynamic";

// One-call boot for the synced UI. Replaces the old waterfall
// (GET /api/workspace -> POST seed -> GET sprints/issues/pages/invites/suite,
// each re-authenticating and some running DDL):
//
//   GET /api/bootstrap[?workspace_id=]
//
// - Auth is checked once; membership comes from the workspace list itself.
// - Workspace choice: the requested workspace_id (must be a membership),
//   else the demo workspace for the demo account, else the first workspace.
// - Everything for the chosen workspace is fetched in one parallel batch of
//   bounded summary queries. Issues carry no description body (peek detail
//   is a separate concern); pages keep their body, capped per page.
// - This route never seeds and never runs DDL. It reports demoNeedsSeed /
//   needsStarterSeed / needsWorkspace flags and the client performs that
//   one write, then re-bootstraps. A missing pages/suite table (fresh DB)
//   reads as empty instead of erroring.
// - Transition history (suite kind "transition") is returned aggregated for
//   CFD / control charts, plus the most recent raw transitions.

const ISSUE_LIMIT = 1200;
const PAGE_LIMIT = 100;
const PAGE_BODY_CAP = 8000;
const SUITE_LIMIT = 500;
const TRANSITION_RECENT_LIMIT = 450; // ~28 days of history for 5 projects
const DEMO_SEED_MARKER = "demo_seeded_v6"; // keep in sync with app/api/demo/seed

// Optional tables (pages/suite) may not exist yet on a fresh database.
async function optional(promise, fallback) {
  try {
    return await promise;
  } catch (e) {
    if (e?.code === "42P01") return fallback;
    throw e;
  }
}

export async function GET(req) {
  const t0 = Date.now();
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const authMs = Date.now() - t0;
  const requestedId = new URL(req.url).searchParams.get("workspace_id") || "";
  const demo = isDemoEmail(user.email);

  const tWorkspaces = Date.now();
  const [workspaces, projects] = await Promise.all([
    sql`
      select w.id, w.name, w.slug, m.role, w.created_at
      from memberships m join workspaces w on w.id = m.workspace_id
      where m.user_id = ${user.id}
      order by (w.slug like 'apex-demo%') desc, w.created_at`,
    sql`
      select p.id, p.workspace_id, p.key, p.name, p.archived, p.created_at
      from projects p join memberships m on m.workspace_id = p.workspace_id
      where m.user_id = ${user.id}
      order by case p.key when 'NW' then 1 when 'MOB' then 2 when 'PLT' then 3
                          when 'POR' then 4 when 'DAT' then 5 else 6 end,
               p.created_at
      limit 200`,
  ]);
  const workspacesMs = Date.now() - tWorkspaces;

  const base = {
    user: { id: user.id, email: user.email, name: user.name },
    workspaces,
    projects,
  };

  if (!workspaces.length) {
    return Response.json({
      ...base,
      workspace: null,
      workspace_id: null,
      role: null,
      issues: [], sprints: [], pages: [], members: [], invites: [],
      suite: [], transitions: [], transitionSummary: { daily: [], cycle: [] },
      plan: null, usage: null, plan_warnings: [], settings: {},
      demoNeedsSeed: demo,
      needsWorkspace: !demo,
      needsStarterSeed: false,
      meta: { timings: { authMs, workspacesMs, dataMs: 0, totalMs: Date.now() - t0 }, counts: {} },
    }, { headers: { "cache-control": "private, no-store" } });
  }

  const workspace = requestedId
    ? workspaces.find((w) => w.id === requestedId)
    : workspaces[0]; // demo workspace sorts first for the demo account
  if (!workspace) return Response.json({ error: "forbidden" }, { status: 403 });
  const wsId = workspace.id;
  const isDemoWorkspace = String(workspace.slug || "").startsWith("apex-demo");

  const tData = Date.now();
  const [
    issues, sprints, pages, members, invites, suite,
    transitions, transitionDaily, transitionCycle, seedState, issueLinks,
  ] = await Promise.all([
    // Bounded issue summary: everything board/backlog/reports need, no
    // description. Newest first so the cap drops the oldest history.
    sql`
      select i.id, i.key, i.title, i.type, i.status, i.priority,
             coalesce(i.points, 0)::int as points, i.blocked, i.labels,
             i.sprint_id, i.project_id, p.key as project_key,
             p.name as project_name, e.title as epic,
             i.created_at, i.updated_at
      from issues i
      join projects p on p.id = i.project_id
      left join epics e on e.id = i.epic_id
      where i.workspace_id = ${wsId}
      order by i.created_at desc
      limit ${ISSUE_LIMIT}`,
    // Sprint planning columns are additive (lib/sprints.js); before the
    // first sprint write they may not exist, so fall back to the old
    // column set instead of failing the whole boot.
    (async () => {
      try {
        return await sql`
          select id, workspace_id, project_id, name, goal, state,
                 starts_on, ends_on, capacity_points, sort_order,
                 actual_started_at, actual_completed_at, created_at
          from sprints where workspace_id = ${wsId}
          order by sort_order, starts_on nulls last, created_at
          limit 200`;
      } catch (e) {
        if (e?.code !== "42703") throw e;
        return sql`
          select id, workspace_id, project_id, name, goal, state,
                 starts_on, ends_on, created_at
          from sprints where workspace_id = ${wsId}
          order by starts_on nulls last, created_at
          limit 200`;
      }
    })(),
    optional(sql`
      select id, workspace_id, title,
             left(body, ${PAGE_BODY_CAP}) as body,
             (length(body) > ${PAGE_BODY_CAP}) as body_truncated,
             linked_issue_ids, author, project_key, created_at, updated_at
      from workspace_pages where workspace_id = ${wsId}
      order by updated_at desc limit ${PAGE_LIMIT}`, []),
    sql`
      select user_id, role, created_at from memberships
      where workspace_id = ${wsId} order by created_at limit 200`,
    sql`
      select email, role, expires_at from invitations
      where workspace_id = ${wsId} and accepted_at is null and expires_at > now()
      order by created_at desc limit 100`,
    optional(sql`
      select id, kind, data, created_at, updated_at
      from workspace_suite_items
      where workspace_id = ${wsId} and kind not in ('transition','billing_profile')
      order by updated_at desc limit ${SUITE_LIMIT}`, []),
    // Raw transitions for the last 28 days: complete chains for the
    // 11-day CFD window plus started events for recently-done work
    // (control chart). Older history is in the aggregates below.
    optional(sql`
      select data->>'issueId' as issue_id, data->>'issueKey' as issue_key,
             data->>'projectKey' as project_key, data->>'sprintId' as sprint_id,
             data->>'from' as from_status, data->>'to' as to_status,
             data->>'at' as at, coalesce((data->>'points')::int, 0) as points,
             data->>'actor' as actor
      from workspace_suite_items
      where workspace_id = ${wsId} and kind = 'transition'
        and (data->>'at')::timestamptz >= now() - interval '28 days'
        and (data->>'sprintId' in (select id::text from sprints where workspace_id = ${wsId} and state = 'active')
             or data->>'to' = 'done')
      order by (data->>'at') desc nulls last
      limit ${TRANSITION_RECENT_LIMIT}`, []),
    // CFD input: transitions into each status, per project per day.
    Promise.resolve([]), // daily aggregate unused by UI; dropped for payload
    // Control-chart input: started -> done per completed issue.
    optional(sql`
      select data->>'issueId' as issue_id, data->>'issueKey' as issue_key,
             data->>'projectKey' as project_key,
             max((data->>'points')::int)::int as points,
             min((data->>'at')::timestamptz) filter (where data->>'to' = 'in_progress') as started_at,
             max((data->>'at')::timestamptz) filter (where data->>'to' = 'done') as done_at
      from workspace_suite_items
      where workspace_id = ${wsId} and kind = 'transition'
        and (data->>'at')::timestamptz >= now() - interval '90 days'
      group by 1, 2, 3
      having max((data->>'at')::timestamptz) filter (where data->>'to' = 'done') is not null
      order by done_at desc
      limit 150`, []),
    sql`
      select
        exists(select 1 from audit_log
               where workspace_id = ${wsId} and action = ${DEMO_SEED_MARKER}) as demo_seeded,
        exists(select 1 from audit_log
               where workspace_id = ${wsId} and action = 'seeded') as starter_seeded`,
      optional((async () => {
      const { ensureIntegrationTables } = await import("../../../lib/integrations");
      await ensureIntegrationTables();
      return sql`select issue_id, blocked_by_issue_id from issue_links
                 where workspace_id = ${wsId} order by created_at limit 1000`;
    })(), []),
]);
  const dataMs = Date.now() - tData;

  // P2: plan + soft-limit usage + settings. Reads only (no DDL): a
  // pre-migration database reports the free plan and empty settings.
  // Billing profile is owner/admin only; viewer/guest never receive it.
  const [{ plan, usage, warnings }, settings] = await Promise.all([
    getPlanUsage(wsId), getSettings(wsId),
  ]);
  const visibleSettings = {
    onboarding: settings.onboarding || null,
    integrations: settings.integrations || null,
    ...(isAdminRole(workspace.role) ? { billing_profile: settings.billing_profile || null } : {}),
  };

  const demoNeedsSeed = demo && (!isDemoWorkspace || !seedState[0]?.demo_seeded);
  const needsStarterSeed =
    !demo && issues.length === 0 && !seedState[0]?.starter_seeded && canWrite(workspace.role);

  return Response.json({
    ...base,
    workspace,
    workspace_id: wsId,
    role: workspace.role,
    issues,
    sprints,
    pages,
    members,
    invites,
    suite,
    transitions,
    transitionSummary: { daily: transitionDaily, cycle: transitionCycle },
    plan, usage, plan_warnings: warnings, billing_note: BILLING_NOTE,
    settings: visibleSettings,
    issue_links: issueLinks,
    demoNeedsSeed,
    needsWorkspace: false,
    needsStarterSeed,
    meta: {
      timings: { authMs, workspacesMs, dataMs, totalMs: Date.now() - t0 },
      counts: {
        issues: issues.length, sprints: sprints.length, pages: pages.length,
        members: members.length, invites: invites.length, suite: suite.length,
        transitions: transitions.length,
        transitionDaily: transitionDaily.length, transitionCycle: transitionCycle.length,
      },
      truncated: {
        issues: issues.length >= ISSUE_LIMIT,
        pages: pages.length >= PAGE_LIMIT,
        suite: suite.length >= SUITE_LIMIT,
      },
    },
  }, { headers: { "cache-control": "private, no-store" } });
}
