-- Apex Agile schema (Neon Postgres). Tenancy wall: workspace_id everywhere.
-- P2 additions: guest role, workspaces.plan, workspace_settings,
-- workspace_attachments, workspace_pages, workspace_suite_items.
-- Idempotent: safe to re-run on an existing database (the app also
-- applies the same changes at runtime via lib/settings.js ensureP2Tables).
create extension if not exists pgcrypto;

create table if not exists workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  created_by text not null, -- neon_auth user id
  plan text not null default 'free', -- free|starter|growth|business (soft limits; billing not connected)
  created_at timestamptz not null default now()
);

create table if not exists memberships (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id text not null, -- neon_auth user id
  role text not null check (role in ('owner','admin','scrum_master','developer','qa','viewer','guest')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin','scrum_master','developer','qa','viewer','guest')),
  token_hash text not null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  key text not null,
  name text not null,
  lead_user_id text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (workspace_id, key)
);

create table if not exists sprints (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  goal text,
  state text not null check (state in ('planned','active','completed')),
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now()
);

create table if not exists epics (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  color text,
  created_at timestamptz not null default now()
);

create table if not exists issues (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  sprint_id uuid references sprints(id) on delete set null,
  epic_id uuid references epics(id) on delete set null,
  key text not null,
  title text not null,
  description text,
  type text not null default 'story' check (type in ('story','bug','task','epic')),
  status text not null default 'todo',
  priority text not null default 'medium' check (priority in ('critical','high','medium','low')),
  points int,
  assignee_user_id text,
  reporter_user_id text,
  blocked boolean not null default false,
  labels text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, key)
);

create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  issue_id uuid not null references issues(id) on delete cascade,
  author_user_id text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists audit_log (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  actor_user_id text,
  action text not null,
  entity text not null,
  entity_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_issues_workspace_project on issues(workspace_id, project_id);
create index if not exists idx_issues_sprint on issues(sprint_id);
create index if not exists idx_memberships_user on memberships(user_id);
create index if not exists idx_audit_workspace on audit_log(workspace_id, created_at desc);

-- P2: existing databases -------------------------------------------------
alter table workspaces add column if not exists plan text not null default 'free';
alter table memberships drop constraint if exists memberships_role_check;
alter table memberships add constraint memberships_role_check
  check (role in ('owner','admin','scrum_master','developer','qa','viewer','guest'));
alter table invitations drop constraint if exists invitations_role_check;
alter table invitations add constraint invitations_role_check
  check (role in ('admin','scrum_master','developer','qa','viewer','guest'));

-- Key-value workspace settings: billing_profile (GST etc.), integrations
-- (github/slack config labels, no secrets), onboarding checklist state.
create table if not exists workspace_settings (
  workspace_id text not null,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, key)
);

-- Attachment metadata + external link only. File storage is NOT
-- configured; no file bytes are stored anywhere.
create table if not exists workspace_attachments (
  id text primary key,
  workspace_id text not null,
  issue_id text,
  page_id text,
  name text not null,
  external_url text,
  mime_type text,
  size_bytes bigint,
  note text,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists idx_attachments_ws on workspace_attachments(workspace_id, created_at desc);
create index if not exists idx_attachments_issue on workspace_attachments(issue_id);

-- Pages + suite items (created lazily by the app too; declared here so a
-- fresh database matches production shape).
create table if not exists workspace_pages (
  id text primary key,
  workspace_id text not null,
  title text not null,
  body text not null default '',
  linked_issue_ids jsonb not null default '[]'::jsonb,
  author text,
  project_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists workspace_suite_items (
  id text primary key,
  workspace_id text not null,
  kind text not null, -- service|incident|automation|automation_log|workflow|issue_type|transition|github|slack|billing_profile|attachment|automation_template
  data jsonb not null default '{}'::jsonb,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_suite_ws_kind on workspace_suite_items(workspace_id, kind, updated_at desc);

-- SpecForge -> Apex integration (lib/integrations.js also creates these
-- lazily at runtime). Only the SHA-256 hash of a token is stored; the
-- plaintext (apex_live_...) is shown once at creation. Tokens are scoped
-- to one workspace, expire (max 365 days, enforced by the API), and are
-- revocable. external_issue_links makes re-push idempotent: one Apex
-- issue per (workspace, source, external story id).
create table if not exists api_tokens (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  token_hash text not null unique,
  scope text not null default 'issues:create',
  created_by text not null, -- neon_auth user id of the owner/admin who minted it
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_api_tokens_workspace on api_tokens(workspace_id, created_at desc);

create table if not exists external_issue_links (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  source text not null, -- e.g. 'specforge'
  external_id text not null, -- story id in the source app
  issue_id uuid not null references issues(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, source, external_id)
);
create index if not exists idx_external_links_issue on external_issue_links(issue_id);

-- Blocked-by links between issues (lib/integrations.js also creates this
-- lazily). Dependency Radar reads these through an issues:read token;
-- the issues.blocked flag remains the quick signal.
create table if not exists issue_links (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  issue_id uuid not null references issues(id) on delete cascade,
  blocked_by_issue_id uuid not null references issues(id) on delete cascade,
  created_by text,
  created_at timestamptz not null default now(),
  primary key (workspace_id, issue_id, blocked_by_issue_id),
  check (issue_id <> blocked_by_issue_id)
);
create index if not exists idx_issue_links_blocker on issue_links(workspace_id, blocked_by_issue_id);

-- Status history for Flow Pulse (lib/integrations.js also creates these
-- lazily). Recording starts at ship; no backfill. issue_history_meta is
-- the per-workspace baseline marker (history_since).
create table if not exists issue_status_history (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  issue_id uuid not null references issues(id) on delete cascade,
  issue_key text not null,
  from_status text,
  to_status text not null,
  source text not null default 'apex',
  actor_user_id text,
  changed_at timestamptz not null default now()
);
create index if not exists idx_issue_history_ws_time on issue_status_history(workspace_id, changed_at);
create index if not exists idx_issue_history_issue on issue_status_history(issue_id, changed_at);
create table if not exists issue_history_meta (
  workspace_id uuid primary key references workspaces(id) on delete cascade,
  history_since timestamptz not null default now()
);

-- Sprint planning (create/edit dialog): capacity + backlog order +
-- actual start/complete, kept apart from the planned starts_on/ends_on
-- window so reports stay honest. lib/sprints.js applies the same
-- additive DDL lazily on write paths.
alter table sprints add column if not exists capacity_points int;
alter table sprints add column if not exists sort_order int not null default 0;
alter table sprints add column if not exists actual_started_at timestamptz;
alter table sprints add column if not exists actual_completed_at timestamptz;
