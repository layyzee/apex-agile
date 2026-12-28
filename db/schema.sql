-- Apex Agile Phase 1 schema (Neon Postgres). Tenancy wall: workspace_id everywhere.
create extension if not exists pgcrypto;

create table if not exists workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  created_by text not null, -- neon_auth user id
  created_at timestamptz not null default now()
);

create table if not exists memberships (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id text not null, -- neon_auth user id
  role text not null check (role in ('owner','admin','scrum_master','developer','qa','viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin','scrum_master','developer','qa','viewer')),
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
