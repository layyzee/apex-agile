// SpecForge/IncidentOps -> Apex integration: scoped API tokens + idempotent push.
//
// Two layers in one file, deliberately:
//  - Pure helpers (hash/generate/validate/CORS/rate-limit/tokenState) with
//    no DB or framework imports, unit-tested by node --test.
//  - DB functions that dynamic-import ./neon.js (and ./audit.js) so the
//    pure layer stays importable without node_modules or DATABASE_URL.
//    Next resolves the dynamic imports at runtime like any other module.
//
// Security shape (same pattern as app/api/sai-sync, with workspace auth):
//  - Tokens are `apex_live_` + 32 random bytes (base64url). Only the
//    SHA-256 hash is stored; the plaintext is returned once at creation.
//  - A token is scoped to ONE workspace and the `issues:create` scope,
//    has a mandatory expiry (max 365 days, enforced at creation), and is
//    revocable. Revoked/expired/wrong-scope tokens get 403; missing or
//    unknown tokens get 401.
//  - CORS is an allowlist (SpecForge on GitHub Pages + local dev). A
//    disallowed origin simply gets no Access-Control-Allow-Origin header.
//  - Rate limit is in-memory per process (120/hr per token and per IP),
//    best-effort across serverless instances, like sai-sync.
import { createHash, randomBytes } from "node:crypto";

export const TOKEN_PREFIX = "apex_live_";
export const TOKEN_SCOPE = "issues:create";
export const READ_SCOPE = "issues:read";
export const TOKEN_SCOPES = [TOKEN_SCOPE, READ_SCOPE];
export const isValidScope = (s) => TOKEN_SCOPES.includes(String(s || "").trim());
export const EXTERNAL_SOURCE = "specforge";
export const INCIDENTOPS_SOURCE = "incidentops";
export const MAX_PAYLOAD_BYTES = 64 * 1024;
export const EXPIRY_CHOICES_DAYS = [30, 90, 365];

/* ---------------- pure helpers ---------------- */

export function hashToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

export function generateToken() {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

// CORS allowlist: SpecForge's real origin plus local dev on any port.
// Everything else (including other github.io users and https://localhost)
// is denied by omission: no ACAO header is emitted for it.
export function isAllowedOrigin(origin) {
  if (!origin || typeof origin !== "string") return false;
  if (origin === "https://layyzee.github.io") return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin);
}

export function corsHeaders(origin, methods = "GET,POST,OPTIONS", extraOrigins = []) {
  const headers = { Vary: "Origin" };
  if (isAllowedOrigin(origin) || extraOrigins.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = methods;
    headers["Access-Control-Allow-Headers"] = "authorization,content-type";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}

// Sliding-window limiter factory. check(key) records the hit and reports
// whether it is within budget. Memory is bounded: expired buckets are
// pruned when the map grows past 10k keys.
export function createRateLimiter({ limit = 120, windowMs = 3600_000, now = Date.now } = {}) {
  const hits = new Map();
  function prune(t) {
    for (const [k, arr] of hits) {
      const kept = arr.filter((x) => t - x < windowMs);
      if (kept.length) hits.set(k, kept); else hits.delete(k);
    }
  }
  return {
    check(key) {
      const t = now();
      if (hits.size > 10000) prune(t);
      const arr = (hits.get(key) || []).filter((x) => t - x < windowMs);
      arr.push(t);
      hits.set(key, arr);
      const allowed = arr.length <= limit;
      return {
        allowed,
        remaining: Math.max(0, limit - arr.length),
        retryAfterMs: allowed ? 0 : Math.max(0, windowMs - (t - arr[0])),
      };
    },
    reset() { hits.clear(); },
  };
}

// Shared limiter for the integration routes: 120 requests/hour per token
// AND per IP (checked under separate keys by the routes).
export const integrationRateLimiter = createRateLimiter({ limit: 120, windowMs: 3600_000 });

export function clientIp(req) {
  return (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim() || "unknown";
}

// Is this token row usable right now, for this scope?
// -> { ok: true } | { ok: false, reason: missing|revoked|expired|wrong_scope }
export function tokenState(row, { now = new Date(), requiredScope = TOKEN_SCOPE } = {}) {
  if (!row) return { ok: false, reason: "missing" };
  if (row.revoked_at) return { ok: false, reason: "revoked" };
  if (row.expires_at && new Date(row.expires_at).getTime() <= now.getTime())
    return { ok: false, reason: "expired" };
  const scopes = String(row.scope || "").split(/[\s,]+/).filter(Boolean);
  if (requiredScope && !scopes.includes(requiredScope))
    return { ok: false, reason: "wrong_scope" };
  return { ok: true };
}

const hasBrackets = (v) => typeof v === "string" && /[[\]]/.test(v);
function deepHasBrackets(v, depth = 0) {
  if (depth > 8) return false;
  if (typeof v === "string") return hasBrackets(v);
  if (Array.isArray(v)) return v.some((x) => deepHasBrackets(x, depth + 1));
  if (v && typeof v === "object")
    return Object.values(v).some((x) => deepHasBrackets(x, depth + 1));
  return false;
}
const cleanStr = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Validate a SpecForge story push payload. Pure: project-in-workspace is
// checked against the DB in pushStory, everything else is checked here.
// Canonical payload:
//   { external_id, project_id, title, approved: true, readiness: "ready",
//     criteria: [{ given, when, then }, ...], points?, warnings?,
//     description?, persona?, goal?, benefit?, labels? }
export function validateStoryPayload(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input))
    return { errors: ["payload_must_be_object"], value: null };
  let bytes = 0;
  try { bytes = new TextEncoder().encode(JSON.stringify(input)).length; } catch { /* unserialisable */ }
  if (bytes > MAX_PAYLOAD_BYTES) errors.push("payload_too_large");
  // Template placeholders like [persona] must never land in Apex.
  if (deepHasBrackets(input)) errors.push("brackets_not_allowed");

  const external_id = cleanStr(input.external_id, 200);
  if (!external_id) errors.push("external_id_required");
  const project_id = cleanStr(input.project_id, 100);
  if (!project_id) errors.push("project_id_required");
  const title = cleanStr(input.title, 200);
  if (!title) errors.push("title_required");
  if (input.approved !== true) errors.push("not_approved");
  if (String(input.readiness || "").trim().toLowerCase() !== "ready")
    errors.push("readiness_not_ready");

  const rawCriteria = Array.isArray(input.criteria) ? input.criteria
    : Array.isArray(input.acceptance_criteria) ? input.acceptance_criteria : null;
  const criteria = [];
  if (!rawCriteria || rawCriteria.length < 1) errors.push("criteria_required");
  else if (rawCriteria.length > 50) errors.push("criteria_too_many");
  else {
    rawCriteria.forEach((c, i) => {
      const given = cleanStr(c?.given, 2000);
      const when = cleanStr(c?.when, 2000);
      const then = cleanStr(c?.then, 2000);
      if (!given || !when || !then) errors.push(`criteria_${i}_incomplete`);
      else criteria.push({ given, when, then });
    });
  }

  let points = null;
  if (input.points != null) {
    if (typeof input.points !== "number" || !Number.isFinite(input.points)
        || input.points < 0 || input.points > 100)
      errors.push("points_invalid");
    else points = Math.round(input.points);
  }

  let warnings = 0;
  if (input.warnings != null) {
    if (!Number.isInteger(input.warnings) || input.warnings < 0 || input.warnings > 1000)
      errors.push("warnings_invalid");
    else warnings = input.warnings;
  }

  const labels = [];
  if (input.labels != null) {
    if (!Array.isArray(input.labels)) errors.push("labels_invalid");
    else for (const l of input.labels.slice(0, 8)) {
      const s = cleanStr(l, 60);
      if (s) labels.push(s);
    }
  }

  if (errors.length) return { errors, value: null };
  return {
    errors,
    value: {
      external_id,
      project_id,
      title,
      criteria,
      points,
      warnings,
      description: cleanStr(input.description, 5000),
      persona: cleanStr(input.persona, 500),
      goal: cleanStr(input.goal, 1000),
      benefit: cleanStr(input.benefit, 1000),
      epic: cleanStr(input.epic, 200),
      invest: (typeof input.invest === "number" && Number.isFinite(input.invest)
        && input.invest >= 0 && input.invest <= 100) ? Math.round(input.invest) : null,
      labels,
    },
  };
}

// Issue description carried into Apex: story line, free description,
// Given/When/Then criteria, and the non-blocking warning count so it is
// visible on the issue itself, not only in the push response.
export function buildStoryDescription(value) {
  const parts = [];
  if (value.persona || value.goal || value.benefit) {
    const bits = [];
    if (value.persona) bits.push(`As a ${value.persona}`);
    if (value.goal) bits.push(`I want ${value.goal}`);
    if (value.benefit) bits.push(`so that ${value.benefit}`);
    parts.push(bits.join(", ") + ".");
  }
  if (value.description) parts.push(value.description);
  const lines = value.criteria.map((c, i) =>
    `${i + 1}. Given ${c.given}\n   When ${c.when}\n   Then ${c.then}`);
  parts.push(`Acceptance criteria:\n${lines.join("\n")}`);
  const meta = [`Source: SpecForge ${value.external_id} (approved, readiness: ready).`];
  if (value.epic) meta.push(`Epic: ${value.epic}.`);
  if (value.invest != null) meta.push(`INVEST score: ${value.invest}/100.`);
  parts.push(meta.join(" "));
  if (value.warnings > 0)
    parts.push(`SpecForge warnings: ${value.warnings} (non-blocking; carried over from SpecForge).`);
  return parts.join("\n\n").slice(0, 10000);
}

// Labels Apex manages for a pushed story. On re-push these are refreshed
// and any other labels a human added in Apex are preserved.
export function managedLabels(value) {
  const labels = ["specforge", ...value.labels];
  if (value.warnings > 0) labels.push(`specforge-warnings-${value.warnings}`);
  return [...new Set(labels)].slice(0, 12);
}
export function mergeLabels(existing, value) {
  const kept = (Array.isArray(existing) ? existing : [])
    .filter((l) => l !== "specforge" && !String(l).startsWith("specforge-warnings-"));
  return [...new Set([...managedLabels(value), ...kept])].slice(0, 16);
}

// text[] literal in the same style as app/api/ws/issues/route.js.
const pgTextArray = (labels) =>
  `{${labels.map((x) => `"${String(x).replaceAll('"', "").replaceAll("\\", "").slice(0, 60)}"`).join(",")}}`;


/* ---- IncidentOps follow-up actions (same token, same core) ---- */
// Canonical payload: { external_id, project_id, title, status: "open",
//   owner?, due_date? (YYYY-MM-DD), incident: { id, title, severity,
//   status, service }, impact?, postmortem_summary?, postmortem_cause?,
//   labels? } Completed follow-ups are excluded by the client AND refused
// here, so a done action can never create fresh Apex work by accident.
export function validateFollowupPayload(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input))
    return { errors: ["payload_must_be_object"], value: null };
  let bytes = 0;
  try { bytes = new TextEncoder().encode(JSON.stringify(input)).length; } catch { /* unserialisable */ }
  if (bytes > MAX_PAYLOAD_BYTES) errors.push("payload_too_large");
  const external_id = cleanStr(input.external_id, 200);
  if (!external_id) errors.push("external_id_required");
  const project_id = cleanStr(input.project_id, 100);
  if (!project_id) errors.push("project_id_required");
  const title = cleanStr(input.title, 200);
  if (!title) errors.push("title_required");
  if (String(input.status || "").trim().toLowerCase() !== "open")
    errors.push("followup_not_open");
  const inc = (input.incident && typeof input.incident === "object") ? input.incident : {};
  const incident = {
    id: cleanStr(inc.id, 60), title: cleanStr(inc.title, 300),
    severity: [1, 2, 3, 4].includes(Number(inc.severity)) ? Number(inc.severity) : null,
    status: cleanStr(inc.status, 40), service: cleanStr(inc.service, 120),
  };
  if (!incident.id) errors.push("incident_id_required");
  let due_date = cleanStr(input.due_date, 10);
  if (due_date && !/^\d{4}-\d{2}-\d{2}$/.test(due_date)) { errors.push("due_date_invalid"); due_date = ""; }
  const labels = [];
  if (input.labels != null) {
    if (!Array.isArray(input.labels)) errors.push("labels_invalid");
    else for (const l of input.labels.slice(0, 8)) { const x = cleanStr(l, 60); if (x) labels.push(x); }
  }
  if (errors.length) return { errors, value: null };
  return { errors, value: {
    external_id, project_id, title, incident, due_date,
    owner: cleanStr(input.owner, 120),
    impact: cleanStr(input.impact, 3000),
    postmortem_summary: cleanStr(input.postmortem_summary, 3000),
    postmortem_cause: cleanStr(input.postmortem_cause, 3000),
    labels,
  } };
}

export function buildFollowupDescription(value) {
  const i = value.incident;
  const parts = [`Follow-up from ${i.id}${i.severity ? ` (SEV${i.severity})` : ""}: ${i.title || "incident"}`];
  const meta = [];
  if (i.service) meta.push(`Service: ${i.service}.`);
  if (i.status) meta.push(`Incident status at push: ${i.status}.`);
  if (value.owner) meta.push(`Owner (IncidentOps): ${value.owner}.`);
  if (value.due_date) meta.push(`Due: ${value.due_date}.`);
  if (meta.length) parts.push(meta.join(" "));
  if (value.impact) parts.push(`Customer impact: ${value.impact}`);
  if (value.postmortem_summary) parts.push(`Postmortem summary: ${value.postmortem_summary}`);
  if (value.postmortem_cause) parts.push(`Root cause: ${value.postmortem_cause}`);
  if (!value.postmortem_summary && !value.postmortem_cause)
    parts.push("Postmortem not drafted yet in IncidentOps at push time.");
  parts.push(`Source: IncidentOps ${value.external_id} (open follow-up; re-push updates this issue, status untouched).`);
  return parts.join("\n\n").slice(0, 10000);
}

export function managedFollowupLabels(value) {
  const labels = ["incidentops", "incident-follow-up", ...value.labels];
  if (value.incident.severity) labels.push(`sev${value.incident.severity}`);
  return [...new Set(labels)].slice(0, 12);
}
export function mergeFollowupLabels(existing, value) {
  const kept = (Array.isArray(existing) ? existing : [])
    .filter((l) => !["incidentops", "incident-follow-up"].includes(l) && !/^sev[1-4]$/.test(String(l)));
  return [...new Set([...managedFollowupLabels(value), ...kept])].slice(0, 16);
}
export function followupPriority(value) {
  return value.incident.severity === 1 ? "urgent"
    : value.incident.severity === 2 ? "high" : "medium";
}

/* ---------------- DB layer ---------------- */

let tablesReady = null;
export function ensureIntegrationTables() {
  if (!tablesReady) {
    tablesReady = (async () => {
      const { sql } = await import("./neon.js");
      await sql`create table if not exists api_tokens (
        id uuid primary key default gen_random_uuid(),
        workspace_id uuid not null references workspaces(id) on delete cascade,
        name text not null,
        token_hash text not null unique,
        scope text not null default 'issues:create',
        created_by text not null,
        expires_at timestamptz not null,
        revoked_at timestamptz,
        last_used_at timestamptz,
        created_at timestamptz not null default now())`;
      await sql`create index if not exists idx_api_tokens_workspace on api_tokens(workspace_id, created_at desc)`;
      await sql`create table if not exists external_issue_links (
        workspace_id uuid not null references workspaces(id) on delete cascade,
        source text not null,
        external_id text not null,
        issue_id uuid not null references issues(id) on delete cascade,
        project_id uuid references projects(id) on delete set null,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        primary key (workspace_id, source, external_id))`;
      await sql`create index if not exists idx_external_links_issue on external_issue_links(issue_id)`;
      // Blocked-by links between issues (Dependency Radar reads these).
      // Additive; the blocked flag stays the quick signal, a link names
      // the actual blocker issue.
      await sql`create table if not exists issue_links (
        workspace_id uuid not null references workspaces(id) on delete cascade,
        issue_id uuid not null references issues(id) on delete cascade,
        blocked_by_issue_id uuid not null references issues(id) on delete cascade,
        created_by text,
        created_at timestamptz not null default now(),
        primary key (workspace_id, issue_id, blocked_by_issue_id),
        check (issue_id <> blocked_by_issue_id))`;
      await sql`create index if not exists idx_issue_links_blocker on issue_links(workspace_id, blocked_by_issue_id)`;
      // Status history for Flow Pulse. Recording starts when this ships:
      // NO backfill of past transitions (that would be invented data).
      // issue_history_meta holds one baseline marker per workspace,
      // stamped at the first recorded change or first Flow snapshot,
      // whichever comes first; history_since in the API is that stamp
      // (or the earliest row, if earlier). Existing issues get no fake
      // creation row; their first recorded row is their next real change.
      await sql`create table if not exists issue_status_history (
        id uuid primary key default gen_random_uuid(),
        workspace_id uuid not null references workspaces(id) on delete cascade,
        issue_id uuid not null references issues(id) on delete cascade,
        issue_key text not null,
        from_status text,
        to_status text not null,
        source text not null default 'apex',
        actor_user_id text,
        changed_at timestamptz not null default now())`;
      await sql`create index if not exists idx_issue_history_ws_time on issue_status_history(workspace_id, changed_at)`;
      await sql`create index if not exists idx_issue_history_issue on issue_status_history(issue_id, changed_at)`;
      await sql`create table if not exists issue_history_meta (
        workspace_id uuid primary key references workspaces(id) on delete cascade,
        history_since timestamptz not null default now())`;
    })().catch((e) => { tablesReady = null; throw e; });
  }
  return tablesReady;
}

// Bearer auth for integration routes.
// -> { token } | { status: 401|403, error }
// 401: missing/malformed/unknown token. 403: revoked/expired/wrong scope.
export async function authenticateBearer(req, requiredScope = TOKEN_SCOPE) {
  const header = req.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(\S+)$/i);
  if (!match) return { status: 401, error: "unauthorized", detail: "Bearer token required" };
  await ensureIntegrationTables();
  const { sql } = await import("./neon.js");
  const rows = await sql`
    select id, workspace_id, name, scope, created_by, expires_at, revoked_at, last_used_at, created_at
    from api_tokens where token_hash = ${hashToken(match[1])} limit 1`;
  const token = rows[0];
  if (!token) return { status: 401, error: "unauthorized", detail: "Unknown token" };
  const state = tokenState(token, { requiredScope });
  if (!state.ok) return { status: 403, error: `token_${state.reason}` };
  // last_used_at, throttled to one write per 5 minutes, best-effort:
  // a failed touch must never fail the request it belongs to.
  const last = token.last_used_at ? new Date(token.last_used_at).getTime() : 0;
  if (Date.now() - last > 5 * 60_000) {
    try { await sql`update api_tokens set last_used_at = now() where id = ${token.id}`; }
    catch { /* best-effort */ }
  }
  return { token };
}

async function auditPush(token, action, issue, value, source = EXTERNAL_SOURCE) {
  try {
    const { writeAudit } = await import("./audit.js");
    await writeAudit(token.workspace_id, token.created_by, action, "issue", issue.id, {
      source,
      external_id: value.external_id,
      key: issue.key,
      ...(value.warnings != null ? { warnings: value.warnings } : {}),
      token_name: token.name,
    });
  } catch { /* writeAudit is already best-effort; never fail the push */ }
}

async function updateLinkedIssue(sql, token, issueId, value, origin, cfg = storyCfg) {
  const rows = await sql`
    select id, key, labels from issues
    where id = ${issueId} and workspace_id = ${token.workspace_id} limit 1`;
  if (!rows[0]) return null;
  const labels = cfg.merge(rows[0].labels, value);
  // Title/description/points/labels refresh; status is deliberately
  // untouched so a re-push never moves work backwards on the board.
  const updated = await sql`
    update issues set title = ${value.title},
      description = ${cfg.description(value)},
      points = coalesce(${value.points ?? null}, points), labels = ${pgTextArray(labels)}::text[],
      updated_at = now()
    where id = ${issueId} and workspace_id = ${token.workspace_id}
    returning id, key`;
  await sql`
    update external_issue_links set updated_at = now()
    where workspace_id = ${token.workspace_id} and source = ${cfg.source}
      and external_id = ${value.external_id}`;
  await auditPush(token, "updated", updated[0], value, cfg.source);
  return {
    status: 200, action: "updated", ...(value.warnings != null ? { warnings: value.warnings } : {}),
    issue: { id: updated[0].id, key: updated[0].key, url: `${origin}/?issue=${encodeURIComponent(updated[0].key)}` },
  };
}

// Idempotent push: (workspace, 'specforge', external_id) identifies the
// story. First push creates the issue (201), re-push updates it (200).
// url is the issue deep link (/?issue=KEY opens the panel in App.jsx).
const storyCfg = {
  source: EXTERNAL_SOURCE, description: buildStoryDescription,
  managed: managedLabels, merge: mergeLabels,
  type: () => "story", priority: () => "medium", points: (v) => v.points,
};
const followupCfg = {
  source: INCIDENTOPS_SOURCE, description: buildFollowupDescription,
  managed: managedFollowupLabels, merge: mergeFollowupLabels,
  type: () => "task", priority: followupPriority, points: () => null,
};
export function pushStory(token, value, origin) { return pushExternal(token, value, origin, storyCfg); }
export function pushFollowup(token, value, origin) { return pushExternal(token, value, origin, followupCfg); }

async function pushExternal(token, value, origin, cfg) {
  await ensureIntegrationTables();
  const { sql } = await import("./neon.js");
  const projects = await sql`
    select id, key, name from projects
    where workspace_id = ${token.workspace_id} and id::text = ${value.project_id}
    limit 1`;
  if (!projects[0])
    return { status: 400, error: "project_not_in_workspace",
             detail: "project_id does not belong to this token's workspace" };
  const project = projects[0];

  const links = await sql`
    select issue_id from external_issue_links
    where workspace_id = ${token.workspace_id} and source = ${cfg.source}
      and external_id = ${value.external_id} limit 1`;
  if (links[0]) {
    const res = await updateLinkedIssue(sql, token, links[0].issue_id, value, origin, cfg);
    if (res) return res;
    // Link pointed at a vanished issue (FK cascade should prevent this);
    // drop the stale link and fall through to create.
    await sql`delete from external_issue_links
      where workspace_id = ${token.workspace_id} and source = ${cfg.source}
        and external_id = ${value.external_id}`;
  }

  // Create with the same key pattern + unique-key retry as ws/issues.
  let lastError = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const maxes = await sql`
        select coalesce(max((regexp_match(key, '-(\\d+)$'))[1]::int), 100) as n
        from issues where workspace_id = ${token.workspace_id} and project_id = ${project.id}`;
      const key = `${project.key}-${Math.max(100, Number(maxes[0].n) || 100) + 1 + attempt}`;
      const rows = await sql`
        insert into issues (workspace_id, project_id, key, title, description,
                            type, status, priority, points, blocked, labels, reporter_user_id)
        values (${token.workspace_id}, ${project.id}, ${key}, ${value.title},
                ${cfg.description(value)}, ${cfg.type(value)}, 'todo', ${cfg.priority(value)},
                ${cfg.points(value)}, false, ${pgTextArray(cfg.managed(value))}::text[],
                ${token.created_by})
        returning id, key`;
      const issue = rows[0];
      const linkRows = await sql`
        insert into external_issue_links (workspace_id, source, external_id, issue_id, project_id)
        values (${token.workspace_id}, ${cfg.source}, ${value.external_id}, ${issue.id}, ${project.id})
        on conflict (workspace_id, source, external_id) do nothing
        returning issue_id`;
      if (!linkRows[0]) {
        // Lost a concurrent-push race: remove our orphan issue, then
        // update the winner's issue instead of duplicating the story.
        await sql`delete from issues where id = ${issue.id} and workspace_id = ${token.workspace_id}`;
        const winner = await sql`
          select issue_id from external_issue_links
          where workspace_id = ${token.workspace_id} and source = ${cfg.source}
            and external_id = ${value.external_id} limit 1`;
        if (winner[0]) {
          const res = await updateLinkedIssue(sql, token, winner[0].issue_id, value, origin, cfg);
          if (res) return res;
        }
        return { status: 409, error: "push_conflict", detail: "Concurrent push; retry" };
      }
      await recordStatusHistory({ workspaceId: token.workspace_id, issueId: issue.id,
        issueKey: issue.key, fromStatus: null, toStatus: "todo", source: cfg.source,
        actorUserId: token.created_by });
      await auditPush(token, "created", issue, value, cfg.source);
      return {
        status: 201, action: "created", ...(value.warnings != null ? { warnings: value.warnings } : {}),
        issue: { id: issue.id, key: issue.key, url: `${origin}/?issue=${encodeURIComponent(issue.key)}` },
      };
    } catch (e) {
      lastError = e;
      if (e?.code !== "23505") break; // only unique-key collisions retry
    }
  }
  console.error(`${cfg.source} push failed`, lastError?.code, lastError?.message);
  return { status: 500, error: "push_failed" };
}

/* ---- Dependency Radar snapshot (read scope) ---- */
// Pure mapper, unit-tested: minimal fields only, hard caps, deep links.
// Issues are the dependency-relevant set (blocked, or on either side of
// a blocked-by link) — never the whole workspace, never descriptions.
export const SNAPSHOT_CAPS = { projects: 100, issues: 500, links: 1000 };
export function shapeDependencySnapshot({ workspace, projects = [], issues = [], links = [], sprints = [] }, origin, fetchedAt = new Date().toISOString()) {
  const sprintById = new Map(sprints.map((sp) => [String(sp.id), sp]));
  const issueIds = new Set(issues.slice(0, SNAPSHOT_CAPS.issues).map((i) => String(i.id)));
  return {
    workspace: { id: workspace?.id || null, name: workspace?.name || null },
    fetched_at: fetchedAt,
    caps: SNAPSHOT_CAPS,
    truncated: {
      projects: projects.length > SNAPSHOT_CAPS.projects,
      issues: issues.length > SNAPSHOT_CAPS.issues,
      links: links.length > SNAPSHOT_CAPS.links,
    },
    projects: projects.slice(0, SNAPSHOT_CAPS.projects).map((p) => ({
      id: p.id, key: p.key, name: p.name,
    })),
    issues: issues.slice(0, SNAPSHOT_CAPS.issues).map((i) => {
      const sp = i.sprint_id ? sprintById.get(String(i.sprint_id)) : null;
      return {
        id: i.id, key: i.key, title: i.title, type: i.type || "story",
        status: i.status, priority: i.priority || "medium",
        points: i.points ?? null, blocked: !!i.blocked,
        project_id: i.project_id,
        sprint: sp ? { id: sp.id, name: sp.name, state: sp.state, ends_on: sp.ends_on || null } : null,
        assignee_assigned: !!i.assignee_user_id,
        created_at: i.created_at || null, updated_at: i.updated_at || null,
        url: `${origin}/?issue=${encodeURIComponent(i.key)}`,
      };
    }),
    // Only links whose both ends survived the issue cap.
    links: links.slice(0, SNAPSHOT_CAPS.links)
      .filter((l) => issueIds.has(String(l.issue_id)) && issueIds.has(String(l.blocked_by_issue_id)))
      .map((l) => ({ issue_id: l.issue_id, blocked_by_issue_id: l.blocked_by_issue_id })),
  };
}

export async function dependencySnapshot(token, origin) {
  await ensureIntegrationTables();
  const { sql } = await import("./neon.js");
  const ws = token.workspace_id;
  const [workspace, projects, issues, links] = await Promise.all([
    sql`select id, name from workspaces where id = ${ws} limit 1`,
    sql`select id, key, name from projects
        where workspace_id = ${ws} and archived = false
        order by created_at limit ${SNAPSHOT_CAPS.projects + 1}`,
    sql`select i.id, i.key, i.title, i.type, i.status, i.priority, i.points,
               i.blocked, i.project_id, i.sprint_id, i.assignee_user_id,
               i.created_at, i.updated_at
        from issues i
        where i.workspace_id = ${ws} and (
          (i.blocked = true and i.status <> 'done')
          or exists (select 1 from issue_links l
                     where l.workspace_id = ${ws}
                       and (l.issue_id = i.id or l.blocked_by_issue_id = i.id)))
        order by i.blocked desc, i.updated_at desc
        limit ${SNAPSHOT_CAPS.issues + 1}`,
    sql`select issue_id, blocked_by_issue_id from issue_links
        where workspace_id = ${ws}
        order by created_at limit ${SNAPSHOT_CAPS.links + 1}`,
  ]);
  const sprintIds = [...new Set(issues.map((i) => i.sprint_id).filter(Boolean))];
  const sprints = sprintIds.length
    ? await sql`select id, name, state, ends_on from sprints
                where workspace_id = ${ws} and id = any(${sprintIds}::uuid[])`
    : [];
  return shapeDependencySnapshot(
    { workspace: workspace[0], projects, issues, links, sprints }, origin);
}

/* ---- Status history (Flow Pulse reads this) ---- */
// Pure decision, unit-tested: creation (from null) always records; a
// status change records; a no-op / status-untouched update never does.
export function shouldRecordHistory(fromStatus, toStatus) {
  if (!toStatus) return false;
  return fromStatus == null || fromStatus !== toStatus;
}

// Best-effort like audit: a history failure must never fail the issue
// write it belongs to. Stamps the workspace baseline marker first time.
export async function recordStatusHistory({ workspaceId, issueId, issueKey,
    fromStatus = null, toStatus, source = "apex", actorUserId = null }) {
  if (!shouldRecordHistory(fromStatus, toStatus)) return false;
  try {
    await ensureIntegrationTables();
    const { sql } = await import("./neon.js");
    await sql`insert into issue_history_meta (workspace_id) values (${workspaceId})
              on conflict (workspace_id) do nothing`;
    await sql`insert into issue_status_history
      (workspace_id, issue_id, issue_key, from_status, to_status, source, actor_user_id)
      values (${workspaceId}, ${issueId}, ${issueKey}, ${fromStatus}, ${toStatus},
              ${String(source || "apex").slice(0, 40)}, ${actorUserId})`;
    return true;
  } catch (e) {
    console.error("status history record failed", e?.code, e?.message);
    return false;
  }
}

/* ---- Flow Pulse snapshot (read scope) ---- */
// Flow Pulse's own origin is allowed ONLY on its snapshot endpoint;
// every other integration endpoint keeps the original allowlist.
export const FLOW_PULSE_ORIGIN = "https://flow-pulse-one.vercel.app";
export const FLOW_PERIODS = [7, 28, 90];
export function parseFlowDays(raw) {
  if (raw == null || raw === "") return { days: 28 };
  const n = Number(raw);
  if (!FLOW_PERIODS.includes(n)) return { error: "days_must_be_7_28_or_90" };
  return { days: n };
}
export const FLOW_CAPS = { projects: 100, issues: 1000, history: 5000 };
// Pure mapper, unit-tested: minimal fields, caps, deep links, history
// sorted oldest-first for client-side stage maths.
export function shapeFlowSnapshot({ workspace, projects = [], issues = [],
    history = [], historySince = null, periodDays = 28 }, origin,
    fetchedAt = new Date().toISOString()) {
  const iso = (v) => (v ? new Date(v).toISOString() : null);
  return {
    workspace: { id: workspace?.id || null, name: workspace?.name || null },
    fetched_at: fetchedAt,
    history_since: iso(historySince),
    period_days: periodDays,
    caps: FLOW_CAPS,
    truncated: {
      projects: projects.length > FLOW_CAPS.projects,
      issues: issues.length > FLOW_CAPS.issues,
      history: history.length > FLOW_CAPS.history,
    },
    projects: projects.slice(0, FLOW_CAPS.projects).map((p) => ({
      id: p.id, key: p.key, name: p.name,
    })),
    issues: issues.slice(0, FLOW_CAPS.issues).map((i) => ({
      key: i.key, title: i.title, type: i.type || "story",
      status: i.status, priority: i.priority || "medium",
      points: i.points ?? null, blocked: !!i.blocked,
      project_id: i.project_id,
      created_at: iso(i.created_at), updated_at: iso(i.updated_at),
      url: `${origin}/?issue=${encodeURIComponent(i.key)}`,
    })),
    history: history.slice(0, FLOW_CAPS.history).map((h) => ({
      issue_key: h.issue_key, from_status: h.from_status ?? null,
      to_status: h.to_status, changed_at: iso(h.changed_at),
      source: h.source || "apex",
    })).sort((a, b) => String(a.changed_at).localeCompare(String(b.changed_at))),
  };
}

export async function flowSnapshot(token, origin, periodDays = 28) {
  await ensureIntegrationTables();
  const { sql } = await import("./neon.js");
  const ws = token.workspace_id;
  // First Flow read stamps the baseline if no change was recorded yet,
  // so history_since is always honest about when recording began.
  await sql`insert into issue_history_meta (workspace_id) values (${ws})
            on conflict (workspace_id) do nothing`;
  const since = new Date(Date.now() - periodDays * 86400_000).toISOString();
  const [workspace, projects, issues, history, meta] = await Promise.all([
    sql`select id, name from workspaces where id = ${ws} limit 1`,
    sql`select id, key, name from projects
        where workspace_id = ${ws} and archived = false
        order by created_at limit ${FLOW_CAPS.projects + 1}`,
    // Open issues first (WIP/blocked must be complete), then recent.
    sql`select key, title, type, status, priority, points, blocked,
               project_id, created_at, updated_at
        from issues where workspace_id = ${ws}
        order by (status = 'done'), updated_at desc
        limit ${FLOW_CAPS.issues + 1}`,
    // History inclusion rule: every row changed within the period,
    // PLUS all rows for issues currently open (aging/stage-so-far),
    // PLUS all rows for issues completed within the period (so cycle
    // time is computable even when work started before the period).
    sql`select h.issue_key, h.from_status, h.to_status, h.changed_at, h.source
        from issue_status_history h
        join issues i on i.id = h.issue_id
        where h.workspace_id = ${ws} and (
          h.changed_at >= ${since}
          or i.status <> 'done'
          or exists (select 1 from issue_status_history d
                     where d.issue_id = h.issue_id and d.to_status = 'done'
                       and d.changed_at >= ${since}))
        order by h.changed_at desc
        limit ${FLOW_CAPS.history + 1}`,
    sql`select history_since from issue_history_meta where workspace_id = ${ws} limit 1`,
  ]);
  return shapeFlowSnapshot({ workspace: workspace[0], projects, issues,
    history, historySince: meta[0]?.history_since || null, periodDays }, origin);
}
