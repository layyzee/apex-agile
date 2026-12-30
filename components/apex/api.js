// Sync layer for the Revamp A UI.
//
// Two honest modes:
//  - demo:   seed data, persisted to localStorage in this browser only.
//  - synced: signed in; issues/pages/members come from the /api/ws/* routes
//            (Neon Postgres). Sprint assignment, ordering, assignee labels,
//            comments, WIP limits, notices and activity have no server
//            table yet, so they live in a local overlay keyed by workspace
//            id. Everything the server owns is read/written through the API
//            and rolled back in the UI if a write fails.

import { seedState } from "./data";
import { isDemoEmail } from "../../lib/auth/shared";

export const SERVER_ROLES = ["owner", "admin", "scrum_master", "developer", "qa", "viewer"];
export const DEMO_KEY = "apex-demo-v1";
const overlayKey = (wsId) => `apex-overlay-${wsId}`;

// Server role -> UI role used by the mockup's permission checks.
export const mapRole = (r) =>
  r === "owner" || r === "admin" ? r : r === "viewer" ? "viewer" : "member";
export const roleLabel = (r) =>
  ({ scrum_master: "scrum master" })[r] || r || "";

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

/* ---------------- synced overlay ---------------- */

function loadOverlay(wsId) {
  try {
    const parsed = JSON.parse(localStorage.getItem(overlayKey(wsId)) || "null");
    if (parsed && typeof parsed === "object") return parsed;
  } catch { /* ignore */ }
  return {};
}

export function persistState(state) {
  try {
    if (state.mode === "demo") {
      if (state.demoEntered) localStorage.setItem(DEMO_KEY, JSON.stringify(state));
      return;
    }
    if (state.mode !== "synced") return;
    const overlay = {
      sprints: state.sprints.filter((s) => s.workspaceId === state.workspaceId),
      wip: state.wip,
      notices: state.notices,
      activity: state.activity,
      issues: Object.fromEntries(state.issues.map((i) => [i.id, {
        sprintId: i.sprintId, order: i.order, assignee: i.assignee, comments: i.comments,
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

function mapIssue(row, idx, total, overlayIssues, activeSprintId, userName, workspaceId) {
  const ov = overlayIssues[row.id] || {};
  const status = STATUS_TO_UI[row.status] || row.status || "todo";
  return {
    id: row.id,
    key: row.key,
    title: row.title,
    desc: row.description || "",
    status,
    priority: PRI_TO_UI[row.priority] || "medium",
    type: ["story", "task", "bug"].includes(row.type) ? row.type : "story",
    points: row.points ?? 0,
    blocked: !!row.blocked,
    // The issues API has no assignee names; default to the signed-in user
    // rather than inventing people. Local overlay may relabel.
    assignee: ov.assignee || (row.labels||[]).find(x=>String(x).startsWith("assignee:"))?.slice(9) || userName,
    projectId: row.project_id || null, projectKey: row.project_key || String(row.key||"").split("-")[0], projectName: row.project_name || "",
    epic: row.epic || (row.labels||[])[2] || "", labels: row.labels || [], category: (row.labels||[])[0] || "", component: (row.labels||[])[1] || "",
    sprintId: "sprintId" in ov ? ov.sprintId : (row.sprint_id || activeSprintId),
    workspaceId,
    order: ov.order ?? total - idx,
    createdDay: dayIndex(row.created_at),
    completedDay: status === "done" ? dayIndex(row.updated_at) : null,
    comments: ov.comments || [],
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
    linkedIssueIds: Array.isArray(row.linked_issue_ids) ? row.linked_issue_ids : [], projectKey: row.project_key || null,
    updatedLabel: dateLabel(row.updated_at) || "just now",
    author: row.author || "—",
  };
}

/* ---------------- boot + workspace load ---------------- */

// Returns { user, workspaces } when signed in, null when signed out.
export async function bootSynced() {
  let data;
  try {
    data = await fetchJson("/api/workspace");
  } catch (e) {
    if (e.status === 401) return null;
    throw e;
  }
  const invite = new URLSearchParams(window.location.search).get("invite");
  if (invite) {
    await post("/api/ws/invites/accept", { token: invite }).catch(() => null);
    window.history.replaceState(null, "", window.location.pathname);
    data = await fetchJson("/api/workspace").catch(() => data);
  }
  if (isDemoEmail(data.user.email)) {
    // Demo account always lands in its seeded demo workspace (admin of
    // that workspace only), never in a generic empty one.
    await post("/api/demo/seed", {}).catch(() => null);
    data = await fetchJson("/api/workspace").catch(() => data);
    const demoFirst = [...(data.workspaces || [])].sort((a, b) =>
      String(b.slug || "").startsWith("apex-demo") - String(a.slug || "").startsWith("apex-demo"));
    if (demoFirst.length) return { user: data.user, workspaces: demoFirst, projects: data.projects || [] };
  }
  if (!data.workspaces?.length) {
    const name = `${data.user.name || data.user.email.split("@")[0]}'s workspace`;
    await post("/api/workspace", { name });
    data = await fetchJson("/api/workspace");
  }
  return { user: data.user, workspaces: data.workspaces, projects: data.projects || [] };
}

export async function loadWorkspaceData(user, workspaces, wsId, allProjects = []) {
  const ws = workspaces.find((w) => w.id === wsId) || workspaces[0];
  const overlay = loadOverlay(ws.id);

  // Starter issues for a fresh workspace (no-op when it already has issues;
  // viewers get 403 and simply read what is there). Demo workspace is
  // seeded by /api/demo/seed instead, with real multi-sprint history.
  if (isDemoEmail(user.email)) {
    await post("/api/demo/seed", {}).catch(() => null);
  } else {
    await post("/api/ws/seed", { workspace_id: ws.id }).catch(() => null);
  }

  // Server sprints (seeded history) merged with the local overlay: overlay
  // state edits win for known ids, overlay-only sprints are kept, so
  // Reports velocity reflects real completed sprints on any device.
  let serverSprints = [];
  try {
    const res = await fetchJson(`/api/ws/sprints?workspace_id=${encodeURIComponent(ws.id)}`);
    serverSprints = (res.sprints || []).map((sp) => ({
      id: sp.id, name: sp.name, goal: sp.goal || "", workspaceId: ws.id, projectId: sp.project_id || null,
      state: sp.state, startLabel: dateLabel(sp.starts_on), endLabel: dateLabel(sp.ends_on),
    }));
  } catch { /* older deployment without sprints route: overlay still works */ }
  const overlayById = Object.fromEntries((overlay.sprints || []).map((sp) => [sp.id, sp]));
  const merged = serverSprints.map((sp) => overlayById[sp.id] ? { ...sp, state: overlayById[sp.id].state, goal: overlayById[sp.id].goal ?? sp.goal } : sp);
  const overlayOnly = (overlay.sprints || []).filter((sp) =>
    !serverSprints.some((x) => x.id === sp.id) &&
    !(String(sp.id).startsWith("sp-") && serverSprints.some((x) => x.name === sp.name)));
  const sprints = merged.length || overlayOnly.length
    ? [...merged, ...overlayOnly]
    : [{
        id: `sp-${ws.id}-1`, name: "Sprint 1", goal: "Current sprint",
        workspaceId: ws.id, state: "active", startLabel: "", endLabel: "",
      }];
  const activeSprint = sprints.find((s) => s.state === "active");

  const { issues: rows } = await fetchJson(`/api/ws/issues?workspace_id=${encodeURIComponent(ws.id)}`);
  const userName = user.name || user.email.split("@")[0];
  const issues = rows.map((row, idx) =>
    mapIssue(row, idx, rows.length, overlay.issues || {}, activeSprint?.id ?? null, userName, ws.id));

  let pages = [];
  let loadWarning = "";
  try {
    const res = await fetchJson(`/api/ws/pages?workspace_id=${encodeURIComponent(ws.id)}`);
    pages = (res.pages || []).map((p) => mapPage(p, ws.id));
  } catch {
    loadWarning = "Pages could not be loaded from the server.";
  }

  let members = [{ id: user.id, name: userName, email: user.email, role: ws.role, isSelf: true }];
  let invites = [];
  try {
    const res = await fetchJson(`/api/ws/invites?workspace_id=${encodeURIComponent(ws.id)}`);
    members = (res.members || []).map((m) => m.user_id === user.id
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
      members.unshift({ id: user.id, name: userName, email: user.email, role: ws.role, isSelf: true });
    }
    invites = (res.invites || []).map((inv) => ({
      id: `${inv.email}-${inv.expires_at}`,
      email: inv.email,
      role: inv.role,
      sentLabel: inv.expires_at ? `expires ${dateLabel(inv.expires_at)}` : "pending",
    }));
  } catch { /* members list is best-effort; workspace still usable */ }

  let suiteItems = [];
  try {
    const res = await fetchJson(`/api/ws/suite?workspace_id=${encodeURIComponent(ws.id)}`);
    suiteItems = res.items || [];
  } catch { /* suite optional on older deploy */ }
  const keyPrefix = issues[0]?.key?.split("-")[0]
    || (ws.name.replace(/[^A-Za-z]/g, "").slice(0, 3) || "APX").toUpperCase();
  const maxKey = issues.reduce((a, i) => {
    const num = parseInt(String(i.key).split("-").pop(), 10);
    return Number.isFinite(num) ? Math.max(a, num) : a;
  }, 1000);

  const projects = (allProjects.length ? allProjects.filter(p=>(p.workspace_id||p.workspaceId)===ws.id) : [...new Map(rows.map(r=>[r.project_id,{id:r.project_id,workspace_id:ws.id,key:r.project_key,name:r.project_name}])).values()])
    .map(p=>({id:p.id,workspaceId:ws.id,key:p.key,name:p.name||p.key}));
  // Attach project key/name to sprints for labels.
  sprints.forEach(sp=>{const p=projects.find(x=>x.id===sp.projectId); if(p){sp.projectKey=p.key; sp.projectName=p.name;}});
  return {
    version: 1,
    mode: "synced",
    projects,
    demoEntered: false,
    todayIdx: 10,
    user: { id: user.id, name: userName, email: user.email },
    role: mapRole(ws.role),
    realRole: ws.role,
    workspaceId: ws.id,
    workspaces: workspaces.map((w) => ({
      id: w.id, name: w.name, role: w.role,
      keyPrefix: w.id === ws.id ? keyPrefix : (w.name.replace(/[^A-Za-z]/g, "").slice(0, 3) || "APX").toUpperCase(),
    })),
    issues,
    sprints,
    pages,
    members,
    invites,
    notices: overlay.notices || [],
    activity: overlay.activity || [],
    wip: overlay.wip || { todo: 8, inprogress: 4, inreview: 3, done: 99 },
    nextKey: maxKey + 1,
    loadWarning,
    suite: suiteItems,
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
  return body;
}

export async function patchIssueRemote(id, patch) {
  const body = issuePatchBody(patch);
  if (!Object.keys(body).length) return;
  await fetchJson(`/api/ws/issues/${encodeURIComponent(id)}`, {
    method: "PATCH", body: JSON.stringify(body),
  });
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
    sprint_id: issue.sprintId && !String(issue.sprintId).startsWith("sp-") ? issue.sprintId : null,
    labels: issue.labels || [],
  });
  return row;
}

export const deleteIssueRemote = (id) =>
  fetchJson(`/api/ws/issues/${encodeURIComponent(id)}`, { method: "DELETE" });

export const createWorkspaceRemote = (name) => post("/api/workspace", { name });

export const inviteRemote = (workspaceId, email, role) =>
  post("/api/ws/invites", { workspace_id: workspaceId, email, role });

export const setMemberRoleRemote = (workspaceId, userId, role) =>
  fetchJson("/api/ws/members", {
    method: "PATCH",
    body: JSON.stringify({ workspace_id: workspaceId, user_id: userId, role }),
  });

export const importCsvRemote = (workspaceId, csv) =>
  post("/api/ws/import", { workspace_id: workspaceId, csv });

export const pageCreateRemote = (workspaceId, title, body, projectKey=null) =>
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

export const suiteCreateRemote=(workspaceId,kind,data)=>post("/api/ws/suite",{workspace_id:workspaceId,kind,data});
export const suitePatchRemote=(id,data)=>fetchJson("/api/ws/suite",{method:"PATCH",body:JSON.stringify({id,data})});
export const suiteDeleteRemote=(id)=>fetchJson(`/api/ws/suite?id=${encodeURIComponent(id)}`,{method:"DELETE"});
export const suiteListRemote=async(workspaceId)=>{const r=await fetchJson(`/api/ws/suite?workspace_id=${encodeURIComponent(workspaceId)}`);return r.items||[];};
