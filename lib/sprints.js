// Sprint planning columns (capacity, backlog order, actual start/
// complete). Same lazy-additive convention as lib/integrations.js:
// DDL runs once per process on sprint write paths; db/schema.sql
// carries the same statements for fresh databases. Pure validation
// lives in lib/sprint-plan.js.
let ready = null;
export function ensureSprintColumns() {
  if (!ready) {
    ready = (async () => {
      const { sql } = await import("./neon.js");
      await sql`alter table sprints add column if not exists capacity_points int`;
      await sql`alter table sprints add column if not exists sort_order int not null default 0`;
      await sql`alter table sprints add column if not exists actual_started_at timestamptz`;
      await sql`alter table sprints add column if not exists actual_completed_at timestamptz`;
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

export const SPRINT_COLUMNS =
  "id, workspace_id, project_id, name, goal, state, starts_on, ends_on, " +
  "capacity_points, sort_order, actual_started_at, actual_completed_at, created_at";
