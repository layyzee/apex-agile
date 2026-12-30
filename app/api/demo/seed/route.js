import { sql } from "../../../../lib/neon";
import { requireUser } from "../../../../lib/auth/require";
import { DEMO_EMAIL } from "../../../../lib/auth/shared";

export const dynamic = "force-dynamic";

// Public demo workspace seed/reset.
//
// Safety: this route only ever acts when the signed-in user IS the public
// demo account (demo@apexagile.app), and only inside that account's own
// demo workspace. It cannot create, reset or read any other user's
// workspace, and it never changes passwords or memberships elsewhere.
// The demo user is 'admin' of the demo workspace only.
const DEMO_WORKSPACE_NAME = "Apex Demo — Northwind Product";
const SEED_MARKER = "demo_seeded_v1";

// [key, title, status, priority, type, points, sprintIndex, createdDaysAgo, completedDaysAgo|null, description]
const ISSUES = [
  ["APX-101", "Workspace switcher in the top bar", "done", "high", "story", 5, 0, 42, 38, ""],
  ["APX-102", "Invite members by email with a role", "done", "high", "story", 8, 0, 42, 36, ""],
  ["APX-103", "Board columns respect WIP limits", "done", "medium", "task", 3, 0, 41, 37, ""],
  ["APX-104", "Fix drag ghost on Safari", "done", "medium", "bug", 2, 0, 40, 39, ""],
  ["APX-105", "Sprint burndown from issue history", "done", "high", "story", 5, 0, 42, 34, ""],
  ["APX-112", "Pages: docs beside the board", "done", "high", "story", 8, 1, 28, 23, ""],
  ["APX-113", "Cmd+K search across issues and pages", "done", "high", "story", 5, 1, 28, 22, ""],
  ["APX-114", "Viewer role is read-only everywhere", "done", "medium", "task", 3, 1, 27, 24, ""],
  ["APX-115", "CSV import from Jira exports", "done", "medium", "story", 5, 1, 28, 20, ""],
  ["APX-116", "Standup mode steps person by person", "done", "low", "story", 3, 1, 26, 21, ""],
  ["APX-121", "De-chip the board cards", "done", "high", "story", 5, 2, 7, 5, "Cards show title, key and points only. Everything else lives in the peek panel."],
  ["APX-122", "Peek panel edits without leaving the board", "done", "high", "story", 8, 2, 7, 3, ""],
  ["APX-123", "Keyboard model: C, /, ?, j/k", "in_progress", "high", "story", 5, 2, 7, null, "Every shortcut is listed under ?."],
  ["APX-124", "Reports drill into filtered issues", "in_progress", "medium", "story", 5, 2, 6, null, ""],
  ["APX-125", "Velocity and CFD from the same data", "in_review", "medium", "task", 3, 2, 6, null, ""],
  ["APX-126", "Admin invites enforce roles server-side", "in_review", "critical", "task", 3, 2, 5, null, "The server checks the role on every action, not just the UI."],
  ["APX-127", "Backlog bulk edit for planning", "todo", "medium", "story", 5, 2, 7, null, ""],
  ["APX-128", "Mobile board stacks, never scrolls sideways", "todo", "high", "bug", 3, 2, 4, null, ""],
  ["APX-129", "Sprint goal on the dashboard", "todo", "low", "task", 2, 2, 7, null, ""],
  ["APX-130", "Notifications for mentions and moves", "in_progress", "low", "story", 3, 2, 3, null, ""],
  ["APX-141", "Saved filters per person", "todo", "medium", "story", 5, null, 18, null, ""],
  ["APX-142", "Cycle time report", "todo", "medium", "task", 3, null, 17, null, ""],
  ["APX-143", "Page templates for retros", "todo", "low", "story", 3, null, 16, null, ""],
  ["APX-144", "Import from Trello JSON", "todo", "low", "task", 5, null, 15, null, ""],
  ["APX-145", "Guest viewers for stakeholders", "todo", "high", "story", 8, null, 14, null, ""],
  ["APX-146", "Audit log for admin actions", "todo", "medium", "task", 5, null, 13, null, ""],
  ["APX-151", "Release notes page from done issues", "todo", "medium", "story", 3, 3, 5, null, ""],
  ["APX-152", "Onboarding checklist for new workspaces", "todo", "high", "story", 5, 3, 5, null, ""],
];

const SPRINTS = [
  // name, goal, state, startsDaysAgo (negative = future), endsDaysAgo
  ["Sprint 12", "Workspaces and invites", "completed", 42, 29],
  ["Sprint 13", "Pages and search", "completed", 28, 15],
  ["Sprint 14", "Quiet board, full keyboard model", "active", 7, -6],
  ["Sprint 15", "Onboarding and release notes", "planned", -7, -20],
];

const PAGES = [
  ["Sprint 14 planning notes", "Goal: quiet board, full keyboard model.\n\nWe agreed cards carry title, key and points only. Priority and assignee move into the peek panel. If a card needs a chip to be understood, the title is wrong.\n\nRisks: drag on touch devices, role checks are server-side.", ["APX-121", "APX-123"]],
  ["How we run standup", "Fifteen minutes, board open, standup mode on.\n\nEach person: what moved, what is next, what is blocked. Blockers become issues before we leave the call, not after.", ["APX-116"]],
  ["Retro — Sprint 13", "Went well: Pages shipped beside the board, search feels instant.\n\nTo improve: reports still felt like theatre. Next sprint every chart must drill into the issues behind it.", []],
];

async function ensurePagesTable() {
  await sql`
    create table if not exists workspace_pages (
      id text primary key,
      workspace_id text not null,
      title text not null,
      body text not null default '',
      linked_issue_ids jsonb not null default '[]'::jsonb,
      author text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )`;
}

// Find or create the demo workspace. Only workspaces the demo user is a
// member of are ever considered, so this can never adopt someone else's.
async function ensureDemoWorkspace(user) {
  const mine = await sql`
    select w.id, w.name, w.slug, m.role
    from memberships m join workspaces w on w.id = m.workspace_id
    where m.user_id = ${user.id} order by w.created_at`;
  let ws = mine.find((w) => String(w.slug || "").startsWith("apex-demo"));
  if (!ws && mine.length) {
    // Demo account already has a workspace (e.g. created by the generic
    // first-sign-in flow before this route existed): adopt its earliest
    // one as the demo workspace instead of piling up a second.
    ws = mine[0];
    await sql`update workspaces set name = ${DEMO_WORKSPACE_NAME},
              slug = ${"apex-demo-" + String(ws.id).slice(0, 8)}
              where id = ${ws.id}`;
  }
  if (!ws) {
    const wsId = crypto.randomUUID();
    const slug = `apex-demo-${Math.random().toString(36).slice(2, 8)}`;
    await sql`insert into workspaces (id, name, slug, created_by)
              values (${wsId}, ${DEMO_WORKSPACE_NAME}, ${slug}, ${user.id})`;
    await sql`insert into memberships (workspace_id, user_id, role)
              values (${wsId}, ${user.id}, 'admin')`;
    ws = { id: wsId, name: DEMO_WORKSPACE_NAME, slug, role: "admin" };
  } else if (ws.role !== "admin") {
    // Demo is admin of its own demo workspace, never owner anywhere.
    await sql`update memberships set role = 'admin'
              where workspace_id = ${ws.id} and user_id = ${user.id}`;
    ws.role = "admin";
  }
  let projects = await sql`select id, key from projects
                           where workspace_id = ${ws.id} order by created_at limit 1`;
  if (!projects[0]) {
    const projectId = crypto.randomUUID();
    await sql`insert into projects (id, workspace_id, key, name, lead_user_id)
              values (${projectId}, ${ws.id}, 'APX', 'Northwind Product', ${user.id})`;
    projects = [{ id: projectId, key: "APX" }];
  }
  return { ws, project: projects[0] };
}

async function seed(user, ws, project) {
  const sprintIds = [];
  for (const [name, goal, state, startAgo, endAgo] of SPRINTS) {
    const id = crypto.randomUUID();
    await sql`insert into sprints (id, workspace_id, project_id, name, goal, state, starts_on, ends_on)
              values (${id}, ${ws.id}, ${project.id}, ${name}, ${goal}, ${state},
                      current_date - ${startAgo}::int, current_date - ${endAgo}::int)`;
    sprintIds.push(id);
  }
  const idByKey = {};
  for (const [key, title, status, priority, type, points, sprintIdx, createdAgo, doneAgo, desc] of ISSUES) {
    const rows = await sql`
      insert into issues (workspace_id, project_id, sprint_id, key, title, description,
                          type, status, priority, points, blocked,
                          reporter_user_id, assignee_user_id, created_at, updated_at)
      values (${ws.id}, ${project.id},
              ${sprintIdx === null ? null : sprintIds[sprintIdx]},
              ${key}, ${title}, ${desc || null}, ${type}, ${status}, ${priority},
              ${points}, false, ${user.id}, ${user.id},
              now() - (${createdAgo}::int * interval '1 day'),
              now() - (${doneAgo === null ? Math.min(createdAgo, 1) : doneAgo}::int * interval '1 day'))
      on conflict (workspace_id, key) do nothing
      returning id`;
    if (rows[0]) idByKey[key] = rows[0].id;
  }
  await ensurePagesTable();
  for (const [title, body, linkedKeys] of PAGES) {
    const linked = linkedKeys.map((k) => idByKey[k]).filter(Boolean);
    await sql`insert into workspace_pages (id, workspace_id, title, body, linked_issue_ids, author)
              values (${crypto.randomUUID()}, ${ws.id}, ${title}, ${body},
                      ${JSON.stringify(linked)}::jsonb, 'Demo User')`;
  }
  await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id)
            values (${ws.id}, ${user.id}, ${SEED_MARKER}, 'workspace', ${ws.id})`;
  return { sprints: SPRINTS.length, issues: Object.keys(idByKey).length, pages: PAGES.length };
}

export async function POST(req) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (String(user.email || "").trim().toLowerCase() !== DEMO_EMAIL) {
    return Response.json(
      { error: "demo_only", detail: "Demo seeding is only available to the public demo account." },
      { status: 403 }
    );
  }
  const body = await req.json().catch(() => ({}));
  const reset = body?.reset === true;
  const { ws, project } = await ensureDemoWorkspace(user);

  const seeded = await sql`select count(*)::int as n from audit_log
                           where workspace_id = ${ws.id} and action = ${SEED_MARKER}`;
  if (seeded[0].n > 0 && !reset) {
    return Response.json({ ok: true, seeded: 0, reason: "already_seeded", workspace_id: ws.id, role: "admin" });
  }
  if (reset) {
    // Light rate limit so the public reset cannot be used to hammer Neon.
    const recent = await sql`select count(*)::int as n from audit_log
                             where workspace_id = ${ws.id} and action = 'demo_reset'
                               and created_at > now() - interval '60 seconds'`;
    if (recent[0].n > 0) {
      return Response.json(
        { error: "rate_limited", detail: "Demo was just reset. Wait a minute and try again." },
        { status: 429 }
      );
    }
    await ensurePagesTable();
    await sql`delete from workspace_pages where workspace_id = ${ws.id}`;
    await sql`delete from issues where workspace_id = ${ws.id}`;
    await sql`delete from sprints where workspace_id = ${ws.id}`;
    await sql`delete from audit_log where workspace_id = ${ws.id} and action = ${SEED_MARKER}`;
    await sql`insert into audit_log (workspace_id, actor_user_id, action, entity, entity_id)
              values (${ws.id}, ${user.id}, 'demo_reset', 'workspace', ${ws.id})`;
  }
  const result = await seed(user, ws, project);
  return Response.json(
    { ok: true, seeded: result.issues, ...result, workspace_id: ws.id, role: "admin", reset },
    { status: 201 }
  );
}
