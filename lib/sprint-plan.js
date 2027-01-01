// Sprint planning rules shared by the UI dialog and /api/ws/sprints.
// Pure helpers only (no DB/framework imports) so node --test can cover
// them without node_modules or DATABASE_URL, like lib/integrations.js.
//
// Model: starts_on/ends_on are the PLANNED window (set at create/edit,
// kept for reporting honesty); actual_started_at/actual_completed_at
// record when the sprint really started/completed. Capacity is the
// team's planned points for this sprint (default: recent velocity).

export const SPRINT_MANAGE_ROLES = ["owner", "admin", "scrum_master"];
export const canManageSprints = (role) => SPRINT_MANAGE_ROLES.includes(role);
export const DURATION_PRESETS = [
  { id: "1w", label: "1 week", days: 7 },
  { id: "2w", label: "2 weeks", days: 14 },
  { id: "3w", label: "3 weeks", days: 21 },
  { id: "4w", label: "4 weeks", days: 28 },
  { id: "custom", label: "Custom", days: null },
];
export const NO_GOAL = "No goal set";
export const hasRealGoal = (goal) => {
  const g = String(goal || "").trim();
  return g.length > 0 && g.toLowerCase() !== NO_GOAL.toLowerCase();
};

const DAY = 86400000;
export const isDateStr = (v) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const toDateStr = (d) => {
  const x = d instanceof Date ? d : new Date(d);
  return Number.isFinite(x.getTime()) ? x.toISOString().slice(0, 10) : "";
};
// Inclusive end: a 14-day sprint starting Mon 5 Jan ends Sun 18 Jan.
export const endForDuration = (start, days) =>
  isDateStr(start) && Number.isFinite(days) && days >= 1
    ? toDateStr(Date.parse(`${start}T00:00:00Z`) + (days - 1) * DAY) : "";
export const durationDays = (start, end) =>
  isDateStr(start) && isDateStr(end)
    ? Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY) + 1
    : null;
export const presetForDays = (days) =>
  DURATION_PRESETS.find((p) => p.days === days)?.id || "custom";

// Validate create/edit input. Returns { value } or { error, message }.
// Dates are optional as a pair (plan now, date later — Jira allows it),
// but start-readiness is checked separately by startProblems().
export function validateSprintInput(input = {}) {
  const name = String(input.name || "").trim().replace(/\s+/g, " ");
  if (!name) return { error: "name_required", message: "Give the sprint a name." };
  if (name.length > 80) return { error: "name_too_long", message: "Sprint name is over 80 characters." };
  const goal = String(input.goal || "").trim();
  if (goal.length > 300) return { error: "goal_too_long", message: "Sprint goal is over 300 characters." };
  const startsOn = input.starts_on || input.startsOn || null;
  const endsOn = input.ends_on || input.endsOn || null;
  if ((startsOn && !endsOn) || (!startsOn && endsOn))
    return { error: "dates_pair", message: "Set both start and end dates, or neither." };
  if (startsOn && (!isDateStr(startsOn) || !isDateStr(endsOn)))
    return { error: "dates_invalid", message: "Dates must be real calendar dates." };
  if (startsOn && endsOn < startsOn)
    return { error: "dates_order", message: "End date is before the start date." };
  if (startsOn && durationDays(startsOn, endsOn) > 92)
    return { error: "dates_too_long", message: "A sprint over 13 weeks is a release, not a sprint." };
  let capacity = input.capacity_points ?? input.capacityPoints ?? null;
  if (capacity === "" || capacity === undefined) capacity = null;
  if (capacity !== null) {
    capacity = Number(capacity);
    if (!Number.isInteger(capacity) || capacity < 0 || capacity > 1000)
      return { error: "capacity_invalid", message: "Capacity must be a whole number of points (0–1000), or blank." };
  }
  return { value: { name, goal, startsOn, endsOn, capacityPoints: capacity } };
}

// Sprints (same project, planned/active, dated) whose planned window
// overlaps [startsOn, endsOn]. Overlap is a warning the user confirms,
// not a hard block: parallel planning is sometimes deliberate.
export function overlappingSprints(sprints, { startsOn, endsOn, excludeId = null } = {}) {
  if (!isDateStr(startsOn) || !isDateStr(endsOn)) return [];
  return (sprints || []).filter((sp) =>
    sp.id !== excludeId && sp.state !== "completed" &&
    isDateStr(sp.startsOn || sp.starts_on) && isDateStr(sp.endsOn || sp.ends_on) &&
    (sp.startsOn || sp.starts_on) <= endsOn && startsOn <= (sp.endsOn || sp.ends_on));
}

// Why a planned sprint cannot start yet. Empty array = ready.
// Jira parity: goal + dates + at least one issue + one active sprint
// per project (starting never silently completes the running sprint).
export function startProblems(sprint, { issueCount = 0, activeSprint = null } = {}) {
  const problems = [];
  if (!sprint || sprint.state !== "planned") problems.push("Only an upcoming sprint can start.");
  if (!hasRealGoal(sprint?.goal)) problems.push("Add a sprint goal — what does done look like?");
  if (!isDateStr(sprint?.startsOn || sprint?.starts_on) || !isDateStr(sprint?.endsOn || sprint?.ends_on))
    problems.push("Set planned start and end dates.");
  if (!issueCount) problems.push("Plan at least one issue into the sprint first.");
  if (activeSprint && activeSprint.id !== sprint?.id)
    problems.push(`“${activeSprint.name}” is already active in this project — complete it first.`);
  return problems;
}

// Next free "Sprint N" name within a project's sprints.
export function nextSprintName(sprints) {
  const nums = (sprints || []).map((sp) => {
    const m = String(sp?.name || "").match(/(\d+)\s*$/);
    return m ? Number(m[1]) : 0;
  });
  return `Sprint ${Math.max(0, ...nums) + 1}`;
}

// Default planned window for a new sprint: starts the day after the
// latest planned/active sprint ends (sequential planning), else next
// Monday. Duration defaults to 2 weeks.
export function defaultWindow(sprints, today = new Date()) {
  const ends = (sprints || [])
    .filter((sp) => sp.state !== "completed" && isDateStr(sp.endsOn || sp.ends_on))
    .map((sp) => sp.endsOn || sp.ends_on).sort();
  let start;
  if (ends.length) {
    start = toDateStr(Date.parse(`${ends[ends.length - 1]}T00:00:00Z`) + DAY);
  } else {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const dow = d.getUTCDay(); // 0 Sun … 6 Sat; next Monday (today if Monday)
    d.setUTCDate(d.getUTCDate() + ((8 - dow) % 7));
    start = toDateStr(d);
  }
  return { startsOn: start, endsOn: endForDuration(start, 14), durationDays: 14 };
}
