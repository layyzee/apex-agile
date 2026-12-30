// Pure CSV + import-preview logic (no DB, unit-testable in scripts/).
// Handles quoted fields, embedded commas/newlines and CRLF — enough for
// Jira/Excel exports. Preview only: nothing here inserts anything.

export function parseCsv(text) {
  const src = String(text || "").replace(/^﻿/, "");
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

// Escape one CSV cell; also neutralise spreadsheet formula injection
// (cells starting with = + - @ or tab/CR get a leading apostrophe).
export function csvCell(value) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}
export const toCsv = (header, rows) =>
  [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

// Canonical import fields and the header spellings that map to them,
// including Jira's export columns.
export const IMPORT_FIELDS = {
  title: ["title", "summary", "name", "issue summary"],
  description: ["description", "desc", "details"],
  type: ["type", "issue type", "issuetype"],
  status: ["status", "state", "column"],
  priority: ["priority"],
  points: ["points", "story points", "storypoints", "custom field (story points)", "estimate", "original estimate"],
  labels: ["labels", "label", "tags"],
  key: ["key", "issue key", "issuekey", "id"],
  project_key: ["project key", "project", "projectkey"],
  assignee: ["assignee", "assigned to", "owner"],
  reporter: ["reporter", "created by"],
};
const normHeader = (h) => String(h || "").trim().toLowerCase().replace(/\s+/g, " ");

export function suggestMapping(headers) {
  const mapping = {};
  const used = new Set();
  headers.forEach((h, idx) => {
    const n = normHeader(h);
    for (const [field, aliases] of Object.entries(IMPORT_FIELDS)) {
      if (!used.has(field) && aliases.includes(n)) {
        mapping[field] = idx; used.add(field); break;
      }
    }
  });
  return mapping;
}

const TYPE_MAP = { story: "story", bug: "bug", task: "task", epic: "epic", "sub-task": "task", subtask: "task", improvement: "task", "new feature": "story" };
const PRIORITY_MAP = { highest: "critical", critical: "critical", blocker: "critical", high: "high", medium: "medium", normal: "medium", low: "low", lowest: "low", minor: "low", trivial: "low" };
const STATUS_MAP = {
  "to do": "todo", todo: "todo", backlog: "todo", open: "todo", new: "todo",
  "in progress": "in_progress", in_progress: "in_progress", doing: "in_progress",
  "in review": "in_review", in_review: "in_review", review: "in_review", testing: "in_review", qa: "in_review",
  done: "done", closed: "done", resolved: "done", complete: "done", completed: "done",
};
const mapValue = (map, v, fallback) => map[String(v || "").trim().toLowerCase()] || fallback;

// previewImport(csvText, {mapping}) -> headers, mapping used (field ->
// header name), unmapped columns, first `previewLimit` normalised rows,
// per-row errors (capped), and summary counts. `mapping` may override by
// field -> header name. Rows without a title are errors, never inserted
// (preview inserts nothing at all).
export function previewImport(csvText, { mapping: override = null, previewLimit = 50, errorLimit = 100 } = {}) {
  const rows = parseCsv(csvText);
  if (!rows.length) return { error: "csv_empty" };
  const headers = rows[0].map((h) => String(h).trim().slice(0, 120));
  const dataRows = rows.slice(1);
  let mapping = suggestMapping(headers);
  if (override && typeof override === "object") {
    for (const [field, headerName] of Object.entries(override)) {
      if (!(field in IMPORT_FIELDS)) continue;
      const idx = headers.findIndex((h) => normHeader(h) === normHeader(headerName));
      if (idx >= 0) mapping[field] = idx;
      else if (headerName == null) delete mapping[field];
    }
  }
  const mappedIdx = new Set(Object.values(mapping));
  const isJira = headers.some((h) => ["issue key", "issue type", "summary"].includes(normHeader(h)));
  const errors = [];
  const preview = [];
  let valid = 0;
  dataRows.forEach((cells, i) => {
    const get = (field) => (mapping[field] != null ? String(cells[mapping[field]] ?? "").trim() : "");
    const rowErrors = [];
    const title = get("title").slice(0, 200);
    if (!title) rowErrors.push("missing title/summary");
    const pointsRaw = get("points");
    let points = null;
    if (pointsRaw) {
      const n = Number(pointsRaw);
      if (Number.isFinite(n)) points = Math.max(0, Math.min(100, Math.round(n)));
      else rowErrors.push(`points not a number: "${pointsRaw.slice(0, 30)}"`);
    }
    if (rowErrors.length && errors.length < errorLimit)
      errors.push({ row: i + 2, errors: rowErrors }); // +2: header + 1-based
    if (!rowErrors.length) valid++;
    if (preview.length < previewLimit) {
      preview.push({
        row: i + 2,
        title: title || null,
        description: get("description").slice(0, 5000) || null,
        type: mapValue(TYPE_MAP, get("type"), "story"),
        status: mapValue(STATUS_MAP, get("status"), "todo"),
        priority: mapValue(PRIORITY_MAP, get("priority"), "medium"),
        points,
        labels: get("labels") ? get("labels").split(/[;,]/).map((s) => s.trim().slice(0, 60)).filter(Boolean).slice(0, 8) : [],
        source_key: get("key").slice(0, 40) || null,
        project_key: get("project_key").slice(0, 20) || null,
        assignee: get("assignee").slice(0, 120) || null,
        valid: rowErrors.length === 0,
      });
    }
  });
  return {
    source: isJira ? "jira" : "generic",
    headers,
    mapping: Object.fromEntries(Object.entries(mapping).map(([f, idx]) => [f, headers[idx]])),
    unmapped_columns: headers.filter((_, idx) => !mappedIdx.has(idx)),
    missing_required: mapping.title == null ? ["title"] : [],
    total_rows: dataRows.length,
    valid_rows: valid,
    invalid_rows: dataRows.length - valid,
    preview,
    preview_truncated: dataRows.length > preview.length,
    errors,
    errors_truncated: dataRows.length - valid > errors.length,
    note: "Preview only — nothing was imported.",
  };
}
