// Pure input sanitisers for P2 settings/attachments (no DB; unit-tested).
const str = (v, max) => (v == null ? "" : String(v).trim().slice(0, max));

// Indian GSTIN: 2-digit state + PAN(10) + entity + Z + checksum char.
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

// Billing profile stored for future invoicing. No payment details are
// accepted here — card/bank fields are dropped, never stored.
export function sanitizeBillingProfile(input = {}) {
  const errors = [];
  const gstin = str(input.gstin, 15).toUpperCase().replace(/\s/g, "");
  if (gstin && !GSTIN_RE.test(gstin)) errors.push("gstin_invalid");
  const pan = str(input.pan, 10).toUpperCase().replace(/\s/g, "");
  if (pan && !PAN_RE.test(pan)) errors.push("pan_invalid");
  const email = str(input.billing_email, 200).toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push("billing_email_invalid");
  const pincode = str(input.pincode, 10);
  if (pincode && !/^[0-9]{6}$/.test(pincode)) errors.push("pincode_invalid");
  return {
    errors,
    value: {
      legal_name: str(input.legal_name, 200),
      gstin, pan, billing_email: email,
      address_line1: str(input.address_line1, 300),
      address_line2: str(input.address_line2, 300),
      city: str(input.city, 100),
      state: str(input.state, 100),
      pincode,
      country: str(input.country, 60) || "India",
    },
  };
}

const SECRET_KEY_RE = /(token|secret|password|passwd|api[_-]?key|webhook|private[_-]?key|credential)/i;
// Integration settings are configuration labels only. OAuth/webhook
// secrets are refused outright (no secret store is configured), and
// `connected` is always reported false until a real OAuth flow exists.
export function sanitizeIntegrations(input = {}) {
  const errors = [];
  const cleanSection = (name, allowed) => {
    const raw = input?.[name];
    if (raw == null) return undefined;
    if (typeof raw !== "object" || Array.isArray(raw)) { errors.push(`${name}_invalid`); return undefined; }
    for (const k of Object.keys(raw))
      if (SECRET_KEY_RE.test(k)) errors.push(`${name}.${k}_secret_not_accepted`);
    const out = {};
    for (const [k, max] of Object.entries(allowed)) {
      if (k === "enabled") { if (typeof raw.enabled === "boolean") out.enabled = raw.enabled; }
      else if (raw[k] != null) out[k] = str(raw[k], max);
    }
    out.connected = false;
    return out;
  };
  const value = {};
  const github = cleanSection("github", { enabled: 0, org: 100, repo: 200, default_branch: 100 });
  const slack = cleanSection("slack", { enabled: 0, workspace: 100, channel: 100 });
  if (github) value.github = github;
  if (slack) value.slack = slack;
  return { errors, value, note: "GitHub/Slack are not connected yet (no OAuth configured); these settings are stored configuration only and no messages are sent. SpecForge uses API tokens instead (see /api/ws/api-tokens)." };
}

export function sanitizeOnboarding(input = {}) {
  const steps = {};
  if (input.steps && typeof input.steps === "object" && !Array.isArray(input.steps)) {
    for (const [k, v] of Object.entries(input.steps).slice(0, 30))
      steps[str(k, 60)] = v === true;
  }
  return {
    errors: [],
    value: {
      steps,
      completed: input.completed === true,
      dismissed: input.dismissed === true,
      updated_at: new Date().toISOString(),
    },
  };
}

// Attachment metadata only. External http(s) links are stored as links;
// data:/javascript:/blob: URLs (i.e. smuggled file bytes) are rejected.
export function sanitizeAttachment(input = {}) {
  const errors = [];
  const name = str(input.name, 200);
  if (!name) errors.push("name_required");
  const externalUrl = str(input.external_url, 2048);
  if (externalUrl) {
    let ok = false;
    try { const u = new URL(externalUrl); ok = u.protocol === "https:" || u.protocol === "http:"; } catch { ok = false; }
    if (!ok) errors.push("external_url_must_be_http_or_https");
  }
  let sizeBytes = null;
  if (input.size_bytes != null && input.size_bytes !== "") {
    const n = Number(input.size_bytes);
    if (Number.isFinite(n) && n >= 0 && n <= 2_147_483_648) sizeBytes = Math.round(n);
    else errors.push("size_bytes_invalid");
  }
  return {
    errors,
    value: {
      name,
      external_url: externalUrl || null,
      mime_type: str(input.mime_type, 100) || null,
      size_bytes: sizeBytes,
      note: str(input.note, 500) || null,
      issue_id: str(input.issue_id, 100) || null,
      page_id: str(input.page_id, 100) || null,
    },
  };
}

export const ATTACHMENT_STORAGE = {
  configured: false,
  mode: "metadata_only",
  note: "File storage is not configured. Only attachment metadata and external links are stored; no file bytes are uploaded or kept.",
};
