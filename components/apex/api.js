// Sync layer for the Revamp A UI.
//
// Two honest modes:
//  - demo:   seed data, persisted to localStorage in this browser only.
//  - synced: signed in; one GET /api/bootstrap returns the user, their
//            workspaces/projects and a bounded summary of the chosen
//            workspace (issues without description bodies, sprints,
//            pages, members, invites, suite items, transition history).
//            Bootstrap never seeds: it flags demoNeedsSeed /
//            needsStarterSeed / needsWorkspace and this layer performs
//            that single write once, then re-bootstraps.
//
// Sprint assignment is server-authoritative: an issue with sprint_id null
// is in the backlog, full stop — it is never coerced into the active
// sprint. The local overlay (v2) only carries what the server has no
// table for: ordering, assignee labels, comments, WIP limits, notices
// and activity. Overlay v1 sprintId entries and ghost "sp-" sprints are
// pruned on migration.

import { seedState } from "./data";

export const SERVER_ROLES = ["owner", "admin", "scrum_master", "developer", "qa", "viewer", "guest"];
export const READONLY_ROLES = ["viewer", "guest"];
export const DEMO_KEY = "apex-demo-v1";
const overlayKey = (wsId) => `apex-overlay-${wsId}`;

// Server role -> UI role used by the mockup's permission checks.
export const mapRole = (r) =>
  r === "owner" || r === "admin" ? r : READONLY_ROLES.includes(r) ? "viewer" : "member";
export const roleLabel = (r) =>
  ({ scrum_master: "scrum master", guest: "guest · client (free)", viewer: "viewer (free)" })[r] || r || "";

const STATUS_TO_UI = { todo: "todo", in_progress: "inprogress", in_review: "inreview", done: "done" };
const STATUS_TO_API = { todo: "todo", inprogress: "in_progress", inreview: "in_review", done: "done" };
const PRI_TO_UI = { critical: "urgent", high: "high", medium: "medium", low: "low" };
const PRI_TO_API = { urgent: "critical", high: "high", medium: "medium", low: "low" };

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { "content-type": "application/json", ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `request_failed_${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
const post = (url, body) => fetchJson(url, { method: "POST", body: JSON.stringify(body) });

/* ---------------- demo persistence ---------------- */

export function loadSavedDemo() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DEMO_KEY) || "null");
    if (parsed && parsed.version === 1 && Array.isArray(parsed.issues)) return parsed;
  } catch { /* fall through to seed */ }
  return null;
}

export function clearSavedDemo() {
  try { localStorage.removeItem(DEMO_KEY); } catch { /* ignore */ }
}

/* ---------------- synced overlay v2 ----------------
   v1 stored per-issue sprintId and whole sprint objects, including ghost
   "sp-" fallback sprints; a stale overlay could drag backlog issues into
   a sprint the server never assigned. v2 drops sprint assignment from
   the overlay entirely (server wins) and prunes ghost sprints. */

const isGhostSprintId = (id) => String(id || "").startsWith("sp-");

function migrateOverlay(parsed) {
  if (!parsed || typeof parsed !== "object") return { version: 2, sprints: [], issues: {} };
  const issues = {};
  for (const [id, ov] of Object.entries(parsed.issues || {})) {
    if (!ov || typeof ov !== "object") continue;
    const { sprintId, ...rest } = ov; // server-authoritative now
    issues[id] = rest;
  }
  return {
    version: 2,
    // Sprints are not stored in the overlay at all: server rows are the
    // only sprint truth. v1 snapshots (including ghost "sp-" fallbacks
    // and pre-reseed server sprints) are pruned here.
    sprints: [],
    wip: parsed.wip,
    notices: parsed.notices,
    activity: parsed.activity,
    issues,
  };
}

function loadOverlay(wsId) {
  try {
    const parsed = JSON.parse(localStorage.getItem(overlayKey(wsId)) || "null");
    if (parsed && typeof parsed === "object") {
      const migrated = migrateOverlay(parsed);
      if (parsed.version !== 2) {
        // Persist the migration so ghost sprints / stale sprintIds are
        // gone for good, not just ignored this load.
        try { localStorage.setItem(overlayKey(wsId), JSON.stringify(migrated)); } catch { /* ignore */ }
      }
      return migrated;
    }
  } catch { /* ignore */ }
  return { version: 2, sprints: [], issues: {} };
}

export function persistState(state) {
  try {
    if (state.mode === "demo") {
      if (state.demoEntered) localStorage.setItem(DEMO_KEY, JSON.stringify(state));
      return;
    }
    if (state.mode !== "synced") return;
    const overlay = {
      version: 2,
      sprints: [], // server-authoritative; never snapshotted locally
      wip: state.wip,
      notices: state.notices,
      activity: state.activity,
      issues: Object.fromEntries(state.issues.map((i) => [i.id, {
        order: i.order, assignee: i.assignee, reporter: i.reporter, comments: i.comments, attachments: i.attachments || [],
      }])),
    };
    localStorage.setItem(overlayKey(state.workspaceId), JSON.stringify(overlay));
  } catch { /* storage full/blocked: UI still works for the session */ }
}

/* ---------------- mapping server rows into UI state ---------------- */

const DAY = 86400000;
// Burndown/CFD window: last 11 days, today = day 10.
function dayIndex(ts) {
  if (!ts) return 10;
  const t = new Date(ts).getTime();
  if (!Number.isFinite(t)) return 10;
  return Math.max(0, Math.min(10, Math.floor((t - (Date.now() - 10 * DAY)) / DAY)));
}

function mapIssue(row, idx, total, overlayIssues, userName, workspaceId, doneAtById) {
  const ov = overlayIssues[row.id] || {};
  const status = STATUS_TO_UI[row.status] || row.status || "todo";
  const doneAt = doneAtById?.get(row.id) || (status === "done" ? row.updated_at : null);
  return {
    id: row.id,
    key: row.key,
    title: row.title,
    // Bootstrap is a summary and omits description bodies; desc stays ""
    // until a detail fetch fills it. Rows that do carry one keep it.
    desc: row.description || "",
    status,
    priority: PRI_TO_UI[row.priority] || "medium",
    type: ["story", "task", "bug"].includes(row.type) ? row.type : "story",
    points: row.points ?? 0,
    blocked: !!row.blocked,
    // The issues API has no assignee names; the seed encodes them as a
    // label, otherwise default to the signed-in user rather than
    // inventing people. Local overlay may relabel.
    assignee: ov.assignee || (row.labels || []).find((x) => String(x).startsWith("assignee:"))?.slice(9) || userName,
    reporter: ov.reporter || (row.labels || []).find((x) => String(x).startsWith("reporter:"))?.slice(9) || userName,
    projectId: row.project_id || null,
    projectKey: row.project_key || String(row.key || "").split("-")[0],
    projectName: row.project_name || "",
    epic: row.epic || (row.labels || [])[2] || "",
    labels: row.labels || [],
    category: (row.labels || [])[0] || "",
    component: (row.labels || [])[1] || "",
    // Server-authoritative: null sprint_id means backlog. Never coerce
    // into the active sprint, never let the overlay override it.
    sprintId: row.sprint_id ?? null,
    workspaceId,
    order: ov.order ?? total - idx,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    createdDay: dayIndex(row.created_at),
    completedDay: status === "done" ? dayIndex(doneAt) : null,
    comments: ov.comments || [],
    attachments: Array.isArray(ov.attachments) ? ov.attachments : [],
  };
}

function dateLabel(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return "";
  if (d.toDateString() === new Date().toDateString()) return "today";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function mapPage(row, workspaceId) {
  return {
    id: row.id,
    title: row.title,
    body: row.body || "",
    workspaceId,
    linkedIssueIds: Array.isArray(row.linked_issue_ids) ? row.linked_issue_ids : [],
    projectKey: row.project_key || null,
    updatedLabel: dateLabel(row.updated_at) || "just now",
    author: row.author || "—",
  };
}

/* ---------------- bootstrap: one call for boot + load ---------------- */

// Cached bootstrap promise per requested workspace ("" = server default).
// bootSynced and the loadWorkspaceData that follows it share one request
// when they target the same workspace. Any seed/create/invite write
// invalidates the cache before re-bootstrapping.
const bootCache = new Map(); // key -> { promise, at }
let lastBoot = null; // most recent bootstrap payload, any key
let lastBootAt = 0;
let seedInFlight = null; // demo/starter seeding happens at most once
const seedAttempted = new Set();
const BOOT_CACHE_TTL_MS = 20000; // dedupes boot+load, never serves stale switches

export function invalidateBootstrapCache() {
  bootCache.clear();
  lastBoot = null;
  lastBootAt = 0;
}

export function fetchBootstrap(workspaceId = "") {
  const key = workspaceId || "";
  const hit = bootCache.get(key);
  if (hit && Date.now() - hit.at < BOOT_CACHE_TTL_MS) return hit.promise;
  const promise = fetchJson(
    `/api/bootstrap${key ? `?workspace_id=${encodeURIComponent(key)}` : ""}`)
    .then((data) => { lastBoot = data; lastBootAt = Date.now(); return data; })
    .catch((e) => { bootCache.delete(key); throw e; });
  bootCache.set(key, { promise, at: Date.now() });
  return promise;
}

// Perform the one write bootstrap asked for (demo seed / starter seed /
// first workspace), then return a fresh bootstrap. Guarded so concurrent
// boot+load paths seed at most once.
async function resolveBootstrapFlags(data, workspaceId = "") {
  if (!data.demoNeedsSeed && !data.needsStarterSeed && !data.needsWorkspace) return data;
  const attemptKey = `${data.demoNeedsSeed ? "demo" : data.needsWorkspace ? "workspace" : "starter"}:${data.workspace_id || data.user?.email || ""}`;
  if (seedAttempted.has(attemptKey) && !seedInFlight) return data;
  seedAttempted.add(attemptKey);
  if (!seedInFlight) {
    seedInFlight = (async () => {
      if (data.demoNeedsSeed) {
        await post("/api/demo/seed", {}).catch(() => null);
      } else if (data.needsWorkspace) {
        const name = `${data.user.name || data.user.email.split("@")[0]}'s workspace`;
        await post("/api/workspace", { name }).catch(() => null);
      } else if (data.needsStarterSeed && data.workspace_id) {
        await post("/api/ws/seed", { workspace_id: data.workspace_id }).catch(() => null);
      }
    })().finally(() => { seedInFlight = null; });
  }
  await seedInFlight;
  invalidateBootstrapCache();
  // After a demo seed the server chooses the demo workspace itself.
  return fetchBootstrap(data.demoNeedsSeed ? "" : workspaceId);
}

// Returns { user, workspaces, projects, workspaceId } when signed in
// (chosen workspace first), null when signed out.
export async function bootSynced() {
  let data;
  try {
    data = await fetchBootstrap();
  } catch (e) {
    if (e.status === 401) return null;
    throw e;
  }
  const invite = new URLSearchParams(window.location.search).get("invite");
  if (invite) {
    await post("/api/ws/invites/accept", { token: invite }).catch(() => null);
    window.history.replaceState(null, "", window.location.pathname);
    invalidateBootstrapCache();
    data = await fetchBootstrap().catch(() => data);
  }
  data = await resolveBootstrapFlags(data);
  if (!data.workspaces?.length) return null;
  // Chosen workspace (demo workspace for the demo account) first, so the
  // caller's workspaces[0] is the workspace bootstrap already loaded and
  // loadWorkspaceData reuses this payload instead of refetching.
  const chosen = data.workspaces.find((w) => w.id === data.workspace_id);
  const workspaces = chosen
    ? [chosen, ...data.workspaces.filter((w) => w.id !== chosen.id)]
    : data.workspaces;
  return {
    user: data.user,
    workspaces,
    projects: data.projects || [],
    workspaceId: data.workspace_id,
  };
}

// Module-level context for fire-and-forget transition logging on status
// changes (patchIssueRemote only receives an issue id).
let activeWorkspaceId = null;
const knownStatus = new Map(); // issueId -> UI status

export async function loadWorkspaceData(user, workspaces, wsId, allProjects = []) {
  let ws = workspaces.find((w) => w.id === wsId) || workspaces[0];

  // Reuse the boot payload when it already describes this workspace and
  // needs no seeding; otherwise one bootstrap call for this workspace.
  let data = lastBoot && lastBoot.workspace_id === ws.id
    && Date.now() - lastBootAt < BOOT_CACHE_TTL_MS
    && !lastBoot.demoNeedsSeed && !lastBoot.needsStarterSeed
    ? lastBoot
    : await fetchBootstrap(ws.id);
  data = await resolveBootstrapFlags(data, ws.id);
  if (data.workspace && data.workspace.id !== ws.id) ws = data.workspace;
  const bootWs = data.workspace || ws;
  const overlay = loadOverlay(ws.id);
  activeWorkspaceId = ws.id;

  // Server sprints only. A ghost fallback is synthesised only when the
  // workspace has no sprints at all (pre-starter-seed), and it is never
  // persisted (overlay v2 stores no sprints).
  const serverSprints = (data.sprints || []).map((sp) => ({
    id: sp.id, name: sp.name, goal: sp.goal || "", workspaceId: ws.id,
    projectId: sp.project_id || null, state: sp.state,
    startsOn: sp.starts_on ? String(sp.starts_on).slice(0, 10) : null,
    endsOn: sp.ends_on ? String(sp.ends_on).slice(0, 10) : null,
    capacityPoints: sp.capacity_points ?? null,
    sortOrder: sp.sort_order ?? 0,
    actualStartedAt: sp.actual_started_at || null,
    actualCompletedAt: sp.actual_completed_at || null,
    startLabel: dateLabel(sp.starts_on), endLabel: dateLabel(sp.ends_on),
  }));
  const dedupedSprints = [...new Map(serverSprints.map((sp) => [sp.id, sp])).values()];
  const sprints = dedupedSprints.length
    ? dedupedSprints
    : [{
        id: `sp-${ws.id}-1`, name: "Sprint 1", goal: "Current sprint",
        workspaceId: ws.id, state: "active", startLabel: "", endLabel: "",
      }];

  const rows = data.issues || [];
  const userName = user.name || user.email.split("@")[0];
  const doneAtById = new Map(
    (data.transitionSummary?.cycle || [])
      .filter((c) => c.issue_id && c.done_at)
      .map((c) => [c.issue_id, c.done_at]));
  const issues = rows.map((row, idx) =>
    mapIssue(row, idx, rows.length, overlay.issues || {}, userName, ws.id, doneAtById));
  knownStatus.clear();
  for (const issue of issues) knownStatus.set(issue.id, issue.status);

  const pages = (data.pages || []).map((p) => mapPage(p, ws.id));
  const loadWarning = data.meta?.truncated?.issues
    ? "Showing the most recent issues only — this workspace has more than the summary limit."
    : "";

  const seenMembers = new Set();
  let members = (data.members || []).filter((m) => {
    if (!m.user_id || seenMembers.has(m.user_id)) return false;
    seenMembers.add(m.user_id); return true;
  }).map((m) => m.user_id === user.id
    ? { id: m.user_id, name: userName, email: user.email, role: m.role, isSelf: true }
    : {
        id: m.user_id,
        // The API returns user ids only; label honestly instead of
        // inventing a name.
        name: `Member ${String(m.user_id).slice(0, 8)}`,
        email: String(m.user_id),
        role: m.role,
        isSelf: false,
      });
  if (!members.some((m) => m.isSelf)) {
    members.unshift({ id: user.id, name: userName, email: user.email, role: bootWs.role, isSelf: true });
  }
  const invites = (data.invites || []).map((inv) => ({
    id: `${inv.email}-${inv.expires_at}`,
    email: inv.email,
    role: inv.role,
    sentLabel: inv.expires_at ? `expires ${dateLabel(inv.expires_at)}` : "pending",
  }));

  const keyPrefix = issues[0]?.key?.split("-")[0]
    || (bootWs.name.replace(/[^A-Za-z]/g, "").slice(0, 3) || "APX").toUpperCase();
  const maxKey = issues.reduce((a, i) => {
    const num = parseInt(String(i.key).split("-").pop(), 10);
    return Number.isFinite(num) ? Math.max(a, num) : a;
  }, 1000);

  const bootProjects = (data.projects || []).filter((p) => p.workspace_id === ws.id);
  const projects = (bootProjects.length
    ? bootProjects
    : allProjects.filter((p) => (p.workspace_id || p.workspaceId) === ws.id))
    .map((p) => ({ id: p.id, workspaceId: ws.id, key: p.key, name: p.name || p.key }));
  // Attach project key/name to sprints for labels.
  sprints.forEach((sp) => {
    const p = projects.find((x) => x.id === sp.projectId);
    if (p) { sp.projectKey = p.key; sp.projectName = p.name; }
  });

  const bootWorkspaces = data.workspaces?.length ? data.workspaces : workspaces;
  return {
    version: 1,
    mode: "synced",
    projects,
    demoEntered: false,
    todayIdx: 10,
    user: { id: user.id, name: userName, email: user.email },
    role: mapRole(bootWs.role),
    realRole: bootWs.role,
    workspaceId: ws.id,
    workspaces: bootWorkspaces.map((w) => ({
      id: w.id, name: w.name, role: w.role,
      keyPrefix: w.id === ws.id ? keyPrefix : (w.name.replace(/[^A-Za-z]/g, "").slice(0, 3) || "APX").toUpperCase(),
    })),
    issues,
    issueLinks: (data.issue_links || []).map((l) => ({
      issueId: l.issue_id, blockedByIssueId: l.blocked_by_issue_id,
    })),
    sprints,
    pages,
    members,
    invites,
    notices: overlay.notices || [],
    activity: overlay.activity || [],
    wip: overlay.wip || { todo: 8, inprogress: 4, inreview: 3, done: 99 },
    nextKey: maxKey + 1,
    loadWarning,
    suite: data.suite || [],
    settings: (data.suite || []).find((i) => i.kind === "settings")?.data || null,
    // Transition history for CFD / control charts: recent raw rows
    // (normalised to {issueId, projectKey, from, to, at}) plus daily
    // aggregates and per-issue started->done cycle rows.
    transitions: (data.transitions || []).map((t) => ({
      issueId: t.issue_id, issueKey: t.issue_key, projectKey: t.project_key,
      sprintId: t.sprint_id, from: t.from_status, to: t.to_status,
      at: t.at, points: t.points, actor: t.actor,
    })),
    transitionSummary: data.transitionSummary || { daily: [], cycle: [] },
    bootstrapMeta: data.meta || null,
  };
}

export function landingState() {
  // Seed data powers the labelled demo preview on the landing page.
  return { ...seedState(), mode: "demo", demoEntered: false, todayIdx: 6, realRole: null, user: null };
}

export function demoState() {
  const saved = loadSavedDemo();
  const base = saved || seedState();
  return {
    ...base,
    mode: "demo",
    demoEntered: true,
    todayIdx: 6,
    realRole: null,
    user: base.user || { name: "Balaji Palani", email: "demo@apex.example" },
  };
}

/* ---------------- remote writes ---------------- */

// UI patch -> API patch. Returns the body sent ({} when nothing syncs).
export function issuePatchBody(patch) {
  const body = {};
  if (patch.status) body.status = STATUS_TO_API[patch.status] || patch.status;
  if (patch.title !== undefined) body.title = patch.title;
  if (patch.desc !== undefined) body.description = patch.desc;
  if (patch.priority) body.priority = PRI_TO_API[patch.priority];
  if (patch.points !== undefined) body.points = patch.points;
  if (patch.type) body.type = patch.type;
  if (patch.blocked !== undefined) body.blocked = patch.blocked;
  // Sprint assignment is server-authoritative; send it through so the
  // server can persist planning moves. Ghost/local sprint ids have no
  // server row, so they map to backlog (null) rather than a bogus id.
  if (patch.sprintId !== undefined) {
    body.sprint_id = patch.sprintId && !isGhostSprintId(patch.sprintId)
      && /^[0-9a-f-]{36}$/i.test(patch.sprintId) ? patch.sprintId : null;
  }
  return body;
}

export async function patchIssueRemote(id, patch) {
  const body = issuePatchBody(patch);
  if (!Object.keys(body).length) return;
  const from = knownStatus.get(id) || null;
  await fetchJson(`/api/ws/issues/${encodeURIComponent(id)}`, {
    method: "PATCH", body: JSON.stringify(body),
  });
  invalidateBootstrapCache();
  if (patch.status) {
    knownStatus.set(id, patch.status);
    // Transition is recorded server-side by PATCH issue.
  }
}

export async function createIssueRemote(workspaceId, issue) {
  const { issue: row } = await post("/api/ws/issues", {
    workspace_id: workspaceId,
    title: issue.title,
    description: issue.desc || null,
    type: issue.type,
    priority: PRI_TO_API[issue.priority] || "medium",
    points: issue.points,
    status: STATUS_TO_API[issue.status] || issue.status || "todo",
    project_id: issue.projectId || null, project_key: issue.projectKey || null,
    sprint_id: issue.sprintId && !isGhostSprintId(issue.sprintId) ? issue.sprintId : null,
    labels: issue.labels || [],
  });
  if (row?.id) knownStatus.set(row.id, STATUS_TO_UI[row.status] || issue.status || "todo");
  invalidateBootstrapCache();
  return row;
}

export const deleteIssueRemote = async (id) => {
  const res = await fetchJson(`/api/ws/issues/${encodeURIComponent(id)}`, { method: "DELETE" });
  invalidateBootstrapCache();
  return res;
};

export const createWorkspaceRemote = async (name) => {
  const res = await post("/api/workspace", { name });
  invalidateBootstrapCache();
  return res;
};

// Guest (client) is a free read-only seat, distinct from viewer for
// plan accounting; the server accepts the literal "guest" role.
export const inviteRemote = (workspaceId, email, role) =>
  post("/api/ws/invites", { workspace_id: workspaceId, email, role });

export const setMemberRoleRemote = (workspaceId, userId, role) =>
  fetchJson("/api/ws/members", {
    method: "PATCH",
    body: JSON.stringify({ workspace_id: workspaceId, user_id: userId, role }),
  });

export const importCsvRemote = async (workspaceId, csv) => {
  const res = await post("/api/ws/import", { workspace_id: workspaceId, csv });
  invalidateBootstrapCache(); // caller reloads the workspace right after
  return res;
};

export const pageCreateRemote = (workspaceId, title, body, projectKey = null) =>
  post("/api/ws/pages", { workspace_id: workspaceId, title, body, linked_issue_ids: [], project_key: projectKey });

export const pageSaveRemote = (id, patch) =>
  fetchJson(`/api/ws/pages/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.body !== undefined ? { body: patch.body } : {}),
      ...(patch.linkedIssueIds !== undefined ? { linked_issue_ids: patch.linkedIssueIds } : {}),
    }),
  });

export const pageDeleteRemote = (id) =>
  fetchJson(`/api/ws/pages/${encodeURIComponent(id)}`, { method: "DELETE" });

export const suiteCreateRemote = (workspaceId, kind, data) => post("/api/ws/suite", { workspace_id: workspaceId, kind, data });
export const suitePatchRemote = (id, data) => fetchJson("/api/ws/suite", { method: "PATCH", body: JSON.stringify({ id, data }) });
export const suiteDeleteRemote = (id) => fetchJson(`/api/ws/suite?id=${encodeURIComponent(id)}`, { method: "DELETE" });
export const suiteListRemote = async (workspaceId) => { const r = await fetchJson(`/api/ws/suite?workspace_id=${encodeURIComponent(workspaceId)}`); return r.items || []; };

export const issueDetailRemote=async(id)=>{const r=await fetchJson(`/api/ws/issues/${encodeURIComponent(id)}`);return r.issue;};
export const createSprintRemote=async(workspaceId,data)=>{const r=await post("/api/ws/sprints",{workspace_id:workspaceId,...data});invalidateBootstrapCache();return r.sprint;};
export const patchSprintRemote=async(id,data)=>{const r=await fetchJson("/api/ws/sprints",{method:"PATCH",body:JSON.stringify({id,...data})});invalidateBootstrapCache();return r;};
export const deleteSprintRemote=async(id)=>{const r=await fetchJson(`/api/ws/sprints?id=${encodeURIComponent(id)}`,{method:"DELETE"});invalidateBootstrapCache();return r;};

/* ---------------- P2: settings / export / audit / search / delete ----------------
   Each helper tries the server endpoint first and throws on failure so
   the UI can fall back honestly (labelled local), never silently fake. */

const settingsKey = (wsId) => `apex-settings-${wsId}`;
export function loadLocalSettings(wsId) {
  try { return JSON.parse(localStorage.getItem(settingsKey(wsId)) || "null"); } catch { return null; }
}
// Save workspace settings (billing profile, integrations, plan choice).
// Tries a suite "settings" item; if the server does not accept that kind
// yet, persists to this browser and reports source:"local".
export async function fetchWorkspaceSettings(workspaceId) {
  return fetchJson(`/api/ws/settings?workspace_id=${encodeURIComponent(workspaceId)}`);
}
// form shape (UI) -> settings API shape. Webhook URLs are secrets: the
// server refuses them, so they stay in this browser only (labelled local).
export async function saveWorkspaceSettings(workspaceId, data) {
  const local = { slackWebhook: data.slackWebhook || "", webhookUrl: data.webhookUrl || "" };
  try { localStorage.setItem(settingsKey(workspaceId), JSON.stringify({ ...data, ...local })); } catch { /* ignore */ }
  const body = {
    workspace_id: workspaceId,
    plan: data.plan || "free",
    billing_profile: {
      legal_name: data.gst?.legalName || "", gstin: data.gst?.gstin || "", pan: data.gst?.pan || "",
      billing_email: data.billingEmail || "", address_line1: data.gst?.address || "",
      state: data.gst?.state || "", city: data.gst?.city || "", pincode: data.gst?.pincode || "",
    },
    integrations: {
      github: { org: data.githubOrg || "", repo: data.githubRepo || "", default_branch: data.githubBranch || "" },
      slack: { workspace: data.slackWorkspace || "", channel: data.slackChannel || "" },
    },
  };
  const res = await fetchJson("/api/ws/settings", { method: "PUT", body: JSON.stringify(body) });
  return { source: "server", item: null, usage: res.usage || null, warnings: res.plan_warnings || [] };
}

export async function exportWorkspaceRemote(workspaceId, format) {
  const res = await fetch(
    `/api/ws/export?workspace_id=${encodeURIComponent(workspaceId)}&format=${encodeURIComponent(format)}`,
    { headers: { accept: format === "csv" ? "text/csv" : "application/json" } });
  if (!res.ok) {
    const err = new Error(`export_failed_${res.status}`); err.status = res.status; throw err;
  }
  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") || "";
  const name = cd.match(/filename="?([^";]+)"?/)?.[1] || `apex-workspace.${format === "csv" ? "csv" : "json"}`;
  return { blob, filename: name };
}

export async function auditLogRemote(workspaceId) {
  const r = await fetchJson(`/api/ws/audit?workspace_id=${encodeURIComponent(workspaceId)}&limit=100`);
  return r.entries || r.audit || r.items || r.log || [];
}

export async function searchRemote(workspaceId, q) {
  const r = await fetchJson(
    `/api/ws/search?workspace_id=${encodeURIComponent(workspaceId)}&q=${encodeURIComponent(q)}`);
  const res = r.results || {};
  const issues = (res.issues || r.issues || []).map((i) => ({ kind: "issue", id: i.id, key: i.key, title: i.title, status: i.status }));
  const pages = (res.pages || r.pages || []).map((p) => ({ kind: "page", id: p.id, title: p.title }));
  return [...issues, ...pages].filter((x) => x.title);
}

export const importPreviewRemote = (workspaceId, csv, mapping) =>
  post("/api/ws/import/preview", { workspace_id: workspaceId, csv, mapping });

export async function attachmentsRemote(workspaceId, issueId) {
  const r = await fetchJson(`/api/ws/attachments?workspace_id=${encodeURIComponent(workspaceId)}&issue_id=${encodeURIComponent(issueId)}`);
  return (r.attachments || []).map((a) => ({
    id: a.id, kind: a.external_url ? "link" : "file-meta", name: a.name, url: a.external_url || "",
    size: a.size_bytes, type: a.mime_type, addedBy: "", server: true,
  }));
}
export async function attachmentCreateRemote(workspaceId, issueId, att) {
  const r = await post("/api/ws/attachments", {
    workspace_id: workspaceId, issue_id: issueId, name: att.name,
    external_url: att.url || undefined, mime_type: att.type || undefined,
    size_bytes: att.size ?? undefined,
  });
  const a = r.attachment;
  return { id: a.id, kind: a.external_url ? "link" : "file-meta", name: a.name, url: a.external_url || "", size: a.size_bytes, type: a.mime_type, server: true };
}
export const attachmentDeleteRemote = (workspaceId, id) =>
  fetchJson(`/api/ws/attachments?workspace_id=${encodeURIComponent(workspaceId)}&id=${encodeURIComponent(id)}`, { method: "DELETE" });

export async function deleteWorkspaceRemote(workspaceId, name) {
  const res = await fetch("/api/workspace", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ workspace_id: workspaceId, name, confirm_name: name }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `delete_failed_${res.status}`); err.status = res.status; throw err;
  }
  invalidateBootstrapCache();
  return data;
}

/* ---------------- SpecForge integration API tokens ----------------
   Owner/admin only, enforced server-side. The plaintext token comes back
   exactly once from create; list/revoke only ever see metadata. */
export async function listApiTokensRemote(workspaceId) {
  const r = await fetchJson(`/api/ws/api-tokens?workspace_id=${encodeURIComponent(workspaceId)}`);
  return r.tokens || [];
}
export const createApiTokenRemote = (workspaceId, name, expiresInDays, scope) =>
  post("/api/ws/api-tokens", { workspace_id: workspaceId, name, expires_in_days: expiresInDays, scope });
export const addIssueLinkRemote = (workspaceId, issueId, blockedByIssueId) =>
  post("/api/ws/issue-links", { workspace_id: workspaceId, issue_id: issueId, blocked_by_issue_id: blockedByIssueId });
export const removeIssueLinkRemote = (workspaceId, issueId, blockedByIssueId) =>
  fetchJson(`/api/ws/issue-links?workspace_id=${encodeURIComponent(workspaceId)}&issue_id=${encodeURIComponent(issueId)}&blocked_by_issue_id=${encodeURIComponent(blockedByIssueId)}`,
    { method: "DELETE" });
export const revokeApiTokenRemote = (workspaceId, id) =>
  fetchJson(`/api/ws/api-tokens?workspace_id=${encodeURIComponent(workspaceId)}&id=${encodeURIComponent(id)}`,
    { method: "DELETE" });
