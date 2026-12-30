// Pure-logic tests for P2 backend libs (no DB / network).
// Run: node scripts/test-p2.mjs
import assert from "node:assert";
import { canWrite, isReadOnlyRole, INVITABLE_ROLES } from "../lib/roles.js";
import { PLANS, getPlan, planWarnings } from "../lib/plans.js";
import { parseCsv, toCsv, previewImport } from "../lib/csv.js";
import { sanitizeBillingProfile, sanitizeIntegrations, sanitizeAttachment } from "../lib/validate.js";

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// roles: viewer + guest read-only, everyone else writes, no owner invite
ok(isReadOnlyRole("guest") && isReadOnlyRole("viewer"), "guest/viewer read-only");
ok(!canWrite("guest") && !canWrite("viewer") && !canWrite(null), "read-only cannot write");
ok(canWrite("owner") && canWrite("qa") && canWrite("scrum_master"), "write roles can write");
ok(INVITABLE_ROLES.includes("guest") && !INVITABLE_ROLES.includes("owner"), "guest invitable, owner not");

// plans: prices + soft warnings (near/over, never throws)
ok(PLANS.free.priceInrMonthly === 0 && PLANS.starter.priceInrMonthly === 299
  && PLANS.growth.priceInrMonthly === 599 && PLANS.business.priceInrMonthly === 999, "plan prices");
ok(getPlan("nonsense").id === "free", "unknown plan falls back to free");
ok(planWarnings("free", { members: 1 }).length === 0, "no warning when comfortable");
ok(planWarnings("free", { members: 4 })[0].level === "near", "80% warns near");
ok(planWarnings("free", { members: 9 })[0].level === "over", "over limit warns over (soft)");

// CSV parse: quotes, embedded comma/newline, CRLF
const parsed = parseCsv('a,b\r\n"x, y","line1\nline2"\r\n1,2');
ok(parsed.length === 3 && parsed[1][0] === "x, y" && parsed[1][1] === "line1\nline2", "csv quoting");
ok(toCsv(["k"], [["=SUM(A1)"]]).includes("'=SUM(A1)"), "formula injection neutralised");

// Jira preview: mapping, value normalisation, row errors, no insert
const jira = [
  "Issue key,Summary,Issue Type,Status,Priority,Custom field (Story Points),Labels",
  'NW-1,"Login, broken",Bug,In Progress,Highest,5,"auth;urgent"',
  "NW-2,,Story,To Do,Low,3,",
  "NW-3,Ship it,Story,Done,Medium,abc,",
].join("\n");
const prev = previewImport(jira);
ok(prev.source === "jira", "jira detected");
ok(prev.mapping.title === "Summary" && prev.mapping.points === "Custom field (Story Points)", "jira mapping");
ok(prev.preview[0].type === "bug" && prev.preview[0].status === "in_progress"
  && prev.preview[0].priority === "critical" && prev.preview[0].points === 5, "jira values normalised");
ok(prev.total_rows === 3 && prev.valid_rows === 1 && prev.invalid_rows === 2, "preview counts");
ok(prev.errors.some((e) => e.row === 3) && prev.errors.some((e) => e.row === 4), "row errors reported");
const remapped = previewImport("Name,Summary\nA,B", { mapping: { title: "Name" } });
ok(remapped.mapping.title === "Name" && remapped.preview[0].title === "A", "mapping override");

// billing: GSTIN/PAN/pincode validation, payment fields dropped
const good = sanitizeBillingProfile({ legal_name: "Acme", gstin: "29abcde1234f1z5", pincode: "560001", card_number: "4111" });
ok(good.errors.length === 0 && good.value.gstin === "29ABCDE1234F1Z5" && !("card_number" in good.value), "billing ok + card dropped");
ok(sanitizeBillingProfile({ gstin: "BAD" }).errors.includes("gstin_invalid"), "bad GSTIN rejected");

// integrations: secrets refused, connected always false
const integ = sanitizeIntegrations({ github: { enabled: true, repo: "acme/app", token: "x" }, slack: { channel: "#eng" } });
ok(integ.errors.some((e) => e.includes("secret_not_accepted")), "integration secret refused");
ok(integ.value.github.connected === false && integ.value.slack.channel === "#eng", "integrations not connected");

// attachments: metadata only, data: URL rejected
ok(sanitizeAttachment({ name: "spec.pdf", external_url: "https://example.com/spec.pdf" }).errors.length === 0, "external link ok");
ok(sanitizeAttachment({ name: "x", external_url: "data:application/pdf;base64,AAAA" }).errors.length > 0, "data URL rejected");
ok(sanitizeAttachment({ external_url: "https://e.com" }).errors.includes("name_required"), "name required");

console.log(`test-p2: ${n} assertions passed`);
