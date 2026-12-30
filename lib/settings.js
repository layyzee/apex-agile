import { sql } from "./neon";
import { getPlan, planWarnings } from "./plans";

// P2 runtime migration + workspace settings.
//
// Same convention as lib/suite.js: DDL runs at most once per process and
// only on write paths. GET routes never call ensureP2Tables(); a missing
// table/column reads as defaults (free plan, empty settings) instead.
// db/schema.sql carries the same DDL for fresh databases.
//
// What it adds:
//  - workspaces.plan (free|starter|growth|business, default free)
//  - 'guest' in memberships/invitations role check constraints
//  - workspace_settings: key-value jsonb per workspace
//    (keys: billing_profile, integrations, onboarding)
//  - workspace_attachments: metadata + external link only, no file bytes
let p2Ready = null;
export function ensureP2Tables() {
  if (!p2Ready) {
    p2Ready = (async () => {
      await sql`alter table workspaces add column if not exists plan text not null default 'free'`;
      // Swap role check constraints (names may vary by how the table was
      // created, so find every check constraint mentioning `role`).
      for (const [table, roles] of [
        ["memberships", "'owner','admin','scrum_master','developer','qa','viewer','guest'"],
        ["invitations", "'admin','scrum_master','developer','qa','viewer','guest'"],
      ]) {
        const cons = await sql`
          select conname from pg_constraint
          where conrelid = ${table}::regclass and contype = 'c'
            and pg_get_constraintdef(oid) ilike '%role%'`;
        for (const c of cons)
          await sql.query(`alter table ${table} drop constraint if exists "${String(c.conname).replaceAll('"', '""')}"`);
        await sql.query(`alter table ${table} add constraint ${table}_role_check check (role in (${roles}))`);
      }
      await sql`create table if not exists workspace_settings (
        workspace_id text not null, key text not null,
        value jsonb not null default '{}'::jsonb, updated_by text,
        updated_at timestamptz not null default now(),
        primary key (workspace_id, key))`;
      await sql`create table if not exists workspace_attachments (
        id text primary key, workspace_id text not null,
        issue_id text, page_id text, name text not null,
        external_url text, mime_type text, size_bytes bigint, note text,
        created_by text, created_at timestamptz not null default now())`;
      await sql`create index if not exists idx_attachments_ws on workspace_attachments(workspace_id, created_at desc)`;
      await sql`create index if not exists idx_attachments_issue on workspace_attachments(issue_id)`;
    })().catch((e) => { p2Ready = null; throw e; });
  }
  return p2Ready;
}

const isMissing = (e) => e?.code === "42P01" || e?.code === "42703"; // table / column

export async function getWorkspacePlan(workspaceId) {
  try {
    const rows = await sql`select plan from workspaces where id = ${workspaceId} limit 1`;
    return getPlan(rows[0]?.plan).id;
  } catch (e) {
    if (isMissing(e)) return "free";
    throw e;
  }
}

export async function getSettings(workspaceId) {
  try {
    const rows = await sql`select key, value, updated_at from workspace_settings where workspace_id = ${workspaceId}`;
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  } catch (e) {
    if (isMissing(e)) return {};
    throw e;
  }
}

export async function setSetting(workspaceId, key, value, userId) {
  await ensureP2Tables();
  const rows = await sql`
    insert into workspace_settings (workspace_id, key, value, updated_by, updated_at)
    values (${workspaceId}, ${key}, ${JSON.stringify(value)}::jsonb, ${userId}, now())
    on conflict (workspace_id, key)
    do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()
    returning key, value, updated_at`;
  return rows[0];
}

// Usage counts for soft plan limits. Optional tables (pages/suite/
// attachments) count as 0 until first created.
export async function getUsage(workspaceId) {
  const optionalCount = async (promise) => {
    try { const r = await promise; return Number(r[0]?.n) || 0; }
    catch (e) { if (isMissing(e)) return 0; throw e; }
  };
  const [base, pages, attachments, suiteItems] = await Promise.all([
    sql`select
      (select count(*)::int from memberships where workspace_id = ${workspaceId} and role not in ('guest','viewer')) as members,
      (select count(*)::int from memberships where workspace_id = ${workspaceId} and role in ('guest','viewer')) as guests,
      (select count(*)::int from projects where workspace_id = ${workspaceId}) as projects,
      (select count(*)::int from issues where workspace_id = ${workspaceId}) as issues`,
    optionalCount(sql`select count(*)::int as n from workspace_pages where workspace_id = ${workspaceId}`),
    optionalCount(sql`select count(*)::int as n from workspace_attachments where workspace_id = ${workspaceId}`),
    optionalCount(sql`select count(*)::int as n from workspace_suite_items where workspace_id = ${workspaceId} and kind <> 'transition'`),
  ]);
  return { ...base[0], pages, attachments, suiteItems };
}

export async function getPlanUsage(workspaceId) {
  const [planId, usage] = await Promise.all([getWorkspacePlan(workspaceId), getUsage(workspaceId)]);
  const plan = getPlan(planId);
  return { plan, usage, warnings: planWarnings(planId, usage) };
}
