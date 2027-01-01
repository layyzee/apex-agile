import { sql } from "../../../../lib/neon";
import { requireUser, requireMembership } from "../../../../lib/auth/require";
import { writeAudit } from "../../../../lib/audit";
import { ensureSprintColumns } from "../../../../lib/sprints";
import {
  canManageSprints, validateSprintInput, overlappingSprints, startProblems,
} from "../../../../lib/sprint-plan";

export const dynamic = "force-dynamic";

// Sprint planning API. Managing sprints (create/edit/start/complete/
// delete/reorder) needs owner/admin/scrum_master — Jira's "Manage
// Sprints" permission. Developer/QA keep issue edit; viewer/guest read.
// starts_on/ends_on are the PLANNED window; actual_started_at /
// actual_completed_at record reality. Completed sprints are locked.

const json = (body, status = 200) => Response.json(body, { status });
const fail = (error, message, status = 400, extra = {}) =>
  json({ error, message, ...extra }, status);

async function projectSprints(workspaceId, projectId) {
  return sql`select id, workspace_id, project_id, name, goal, state, starts_on, ends_on, capacity_points, sort_order, actual_started_at, actual_completed_at, created_at from sprints
    where workspace_id = ${workspaceId} and project_id = ${projectId}
    order by sort_order, starts_on nulls last, created_at`;
}

// GET ?workspace_id= -> sprints in the workspace. Members only.
export async function GET(req) {
  const user = await requireUser();
  if (!user) return fail("unauthenticated", "Sign in first.", 401);
  const workspaceId = new URL(req.url).searchParams.get("workspace_id");
  if (!workspaceId) return fail("workspace_id_required", "workspace_id is required.");
  const role = await requireMembership(user.id, workspaceId);
  if (!role) return fail("forbidden", "Not a member of this workspace.", 403);
  await ensureSprintColumns();
  const rows = await sql`select id, workspace_id, project_id, name, goal, state, starts_on, ends_on, capacity_points, sort_order, actual_started_at, actual_completed_at, created_at from sprints
    where workspace_id = ${workspaceId}
    order by sort_order, starts_on nulls last, created_at`;
  return json({ sprints: rows });
}

export async function POST(req) {
  const user = await requireUser();
  if (!user) return fail("unauthenticated", "Sign in first.", 401);
  const b = await req.json().catch(() => ({}));
  const ws = String(b.workspace_id || "");
  const role = await requireMembership(user.id, ws);
  if (!canManageSprints(role))
    return fail("forbidden", "Only owner, admin or scrum master can create sprints.", 403);
  const v = validateSprintInput(b);
  if (v.error) return fail(v.error, v.message);
  const proj = b.project_id
    ? await sql`select id, key, name from projects where id = ${b.project_id} and workspace_id = ${ws} limit 1`
    : await sql`select id, key, name from projects where workspace_id = ${ws}
        order by case key when 'NW' then 1 else 2 end, created_at limit 1`;
  if (!proj[0]) return fail("no_project", "This workspace has no project to plan into.");
  await ensureSprintColumns();
  const siblings = await projectSprints(ws, proj[0].id);
  const overlaps = overlappingSprints(siblings, v.value);
  if (overlaps.length && !b.confirm_overlap)
    return fail("overlap", `Planned dates overlap ${overlaps.map((s) => `“${s.name}”`).join(", ")}.`,
      409, { overlaps: overlaps.map((s) => ({ id: s.id, name: s.name })) });
  const sortOrder = siblings.filter((s) => s.state === "planned")
    .reduce((m, s) => Math.max(m, s.sort_order || 0), 0) + 1;
  const rows = await sql`insert into sprints
      (workspace_id, project_id, name, goal, state, starts_on, ends_on, capacity_points, sort_order)
    values (${ws}, ${proj[0].id}, ${v.value.name}, ${v.value.goal || null}, 'planned',
      ${v.value.startsOn}, ${v.value.endsOn}, ${v.value.capacityPoints}, ${sortOrder})
    returning id, workspace_id, project_id, name, goal, state, starts_on, ends_on, capacity_points, sort_order, actual_started_at, actual_completed_at, created_at`;
  rows[0].project_key = proj[0].key;
  rows[0].project_name = proj[0].name;
  await writeAudit(ws, user.id, "sprint_created", "sprint", rows[0].id,
    { name: v.value.name, project_key: proj[0].key, starts_on: v.value.startsOn,
      ends_on: v.value.endsOn, capacity_points: v.value.capacityPoints });
  return json({ sprint: rows[0] }, 201);
}

// PATCH { id, ...fields } edits; { id, state } starts/completes;
// { id, move: "up"|"down" } reorders upcoming sprints.
export async function PATCH(req) {
  const user = await requireUser();
  if (!user) return fail("unauthenticated", "Sign in first.", 401);
  const b = await req.json().catch(() => ({}));
  const id = String(b.id || "");
  if (!id) return fail("id_required", "Sprint id is required.");
  await ensureSprintColumns();
  const cur = (await sql`select id, workspace_id, project_id, name, goal, state, starts_on, ends_on, capacity_points, sort_order, actual_started_at, actual_completed_at, created_at from sprints where id = ${id} limit 1`)[0];
  if (!cur) return fail("not_found", "Sprint not found.", 404);
  const role = await requireMembership(user.id, cur.workspace_id);
  if (!canManageSprints(role))
    return fail("forbidden", "Only owner, admin or scrum master can manage sprints.", 403);
  if (cur.state === "completed")
    return fail("sprint_locked", "Completed sprints are locked — history stays as it ran.", 409);

  // Reorder upcoming sprints (backlog planning sequence).
  if (b.move === "up" || b.move === "down") {
    if (cur.state !== "planned")
      return fail("not_upcoming", "Only upcoming sprints can be reordered.", 409);
    const planned = (await projectSprints(cur.workspace_id, cur.project_id))
      .filter((s) => s.state === "planned");
    const idx = planned.findIndex((s) => s.id === id);
    const swap = planned[idx + (b.move === "up" ? -1 : 1)];
    if (!swap) return json({ sprint: cur, moved: false });
    // Normalise to 1..n so legacy sort_order=0 rows order deterministically.
    const ordered = [...planned];
    [ordered[idx], ordered[idx + (b.move === "up" ? -1 : 1)]] =
      [ordered[idx + (b.move === "up" ? -1 : 1)], ordered[idx]];
    for (let i = 0; i < ordered.length; i++)
      await sql`update sprints set sort_order = ${i + 1} where id = ${ordered[i].id}`;
    await writeAudit(cur.workspace_id, user.id, "sprint_reordered", "sprint", id,
      { name: cur.name, move: b.move });
    const rows = await sql`select id, workspace_id, project_id, name, goal, state, starts_on, ends_on, capacity_points, sort_order, actual_started_at, actual_completed_at, created_at from sprints where id = ${id}`;
    return json({ sprint: rows[0], moved: true });
  }

  // Edit fields (merged with current, then validated as a whole).
  const editing = ["name", "goal", "starts_on", "ends_on", "capacity_points"]
    .some((k) => k in b);
  let value = null;
  if (editing) {
    const v = validateSprintInput({
      name: "name" in b ? b.name : cur.name,
      goal: "goal" in b ? b.goal : cur.goal || "",
      starts_on: "starts_on" in b ? b.starts_on : cur.starts_on,
      ends_on: "ends_on" in b ? b.ends_on : cur.ends_on,
      capacity_points: "capacity_points" in b ? b.capacity_points : cur.capacity_points,
    });
    if (v.error) return fail(v.error, v.message);
    value = v.value;
    const siblings = await projectSprints(cur.workspace_id, cur.project_id);
    const overlaps = overlappingSprints(siblings, { ...value, excludeId: id });
    if (overlaps.length && !b.confirm_overlap)
      return fail("overlap", `Planned dates overlap ${overlaps.map((s) => `“${s.name}”`).join(", ")}.`,
        409, { overlaps: overlaps.map((s) => ({ id: s.id, name: s.name })) });
  }
  const merged = value || {
    name: cur.name, goal: cur.goal || "", startsOn: cur.starts_on,
    endsOn: cur.ends_on, capacityPoints: cur.capacity_points,
  };

  // State transitions.
  let state = cur.state;
  let returned = 0;
  if (b.state && b.state !== cur.state) {
    if (b.state === "active" && cur.state === "planned") {
      const [count] = await sql`select count(*)::int as n from issues where sprint_id = ${id}`;
      const active = (await sql`select id, name from sprints
        where workspace_id = ${cur.workspace_id} and project_id = ${cur.project_id}
          and state = 'active' and id <> ${id} limit 1`)[0] || null;
      const problems = startProblems(
        { ...cur, goal: merged.goal, startsOn: merged.startsOn, endsOn: merged.endsOn },
        { issueCount: count.n, activeSprint: active });
      if (problems.length)
        return fail("not_ready_to_start", problems.join(" "), 409, { problems });
      state = "active";
    } else if (b.state === "completed" && cur.state === "active") {
      state = "completed";
    } else {
      return fail("bad_transition",
        `A ${cur.state} sprint cannot become ${b.state}.`, 409);
    }
  }

  if (state === "completed" && cur.state === "active") {
    const r = await sql`update issues set sprint_id = null, updated_at = now()
      where sprint_id = ${id} and status <> 'done' returning id`;
    returned = r.length;
  }
  const rows = await sql`update sprints set
      name = ${merged.name}, goal = ${merged.goal || null},
      starts_on = ${merged.startsOn}, ends_on = ${merged.endsOn},
      capacity_points = ${merged.capacityPoints}, state = ${state},
      actual_started_at = case when ${state} = 'active' and actual_started_at is null
        then now() else actual_started_at end,
      actual_completed_at = case when ${state} = 'completed' and actual_completed_at is null
        then now() else actual_completed_at end
    where id = ${id} returning id, workspace_id, project_id, name, goal, state, starts_on, ends_on, capacity_points, sort_order, actual_started_at, actual_completed_at, created_at`;
  const action = state !== cur.state
    ? (state === "active" ? "sprint_started" : "sprint_completed")
    : "sprint_edited";
  await writeAudit(cur.workspace_id, user.id, action, "sprint", id,
    { name: merged.name, from_state: cur.state, to_state: state,
      starts_on: merged.startsOn, ends_on: merged.endsOn,
      capacity_points: merged.capacityPoints, returned_to_backlog: returned });
  return json({ sprint: rows[0], returned });
}

// DELETE ?id= — upcoming sprints only; issues return to the backlog.
export async function DELETE(req) {
  const user = await requireUser();
  if (!user) return fail("unauthenticated", "Sign in first.", 401);
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!id) return fail("id_required", "Sprint id is required.");
  await ensureSprintColumns();
  const cur = (await sql`select id, workspace_id, project_id, name, goal, state, starts_on, ends_on, capacity_points, sort_order, actual_started_at, actual_completed_at, created_at from sprints where id = ${id} limit 1`)[0];
  if (!cur) return fail("not_found", "Sprint not found.", 404);
  const role = await requireMembership(user.id, cur.workspace_id);
  if (!canManageSprints(role))
    return fail("forbidden", "Only owner, admin or scrum master can delete sprints.", 403);
  if (cur.state !== "planned")
    return fail("not_upcoming",
      cur.state === "active"
        ? "Complete the active sprint before deleting anything."
        : "Completed sprints are locked history.", 409);
  const moved = await sql`update issues set sprint_id = null, updated_at = now()
    where sprint_id = ${id} returning id`;
  await sql`delete from sprints where id = ${id}`;
  await writeAudit(cur.workspace_id, user.id, "sprint_deleted", "sprint", id,
    { name: cur.name, issues_returned_to_backlog: moved.length });
  return json({ deleted: true, returned: moved.length });
}
