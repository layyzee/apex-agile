# Apex Agile — Backend and Auth Phase Plan (₹0 Budget)

**For:** Balaji Palani, solo builder. **Product:** Apex Agile, a tool other organisations will use.
**Date:** 28 December 2026. Prices and free-tier limits checked December 2026; re-check before relying on them.

**The constraint that decides everything:** ₹0 per month. No paid tier anywhere in the build path. Every limit below is lived with honestly, not worked around with abuse tricks. Paid plans appear only as triggers for when revenue arrives.

## Recommendation: Neon + Better Auth + Vercel Hobby

Build on **Neon** (free Postgres), **Better Auth** (free, MIT-licensed, runs inside your app with users stored in your own database) and **Next.js on Vercel Hobby**. This is the stack that survives longest at ₹0:

- **No death by pause.** Supabase Free pauses a project after one week of inactivity — a demo link shared with a hiring manager or a first user can be dead when they open it. Neon scales compute to zero when idle and wakes on the next request. First hit is slower; the product is always alive.
- **Double the database.** Neon Free gives 1 GB of Postgres storage per project and 100 compute-unit hours (CU-hours) a month, against Supabase Free's 500 MB.
- **Auth you own.** Better Auth stores users, sessions, organisations, members and invitations in your Postgres. No per-user pricing, no 20-member organisation cap, no custom-role paywall — the exact limits that make Clerk expensive for a B2B tool. The Auth.js maintainers now recommend Better Auth for new projects.
- **Portable exit.** Standard Postgres plus auth tables in your own database means moving hosts later is a migration, not an extraction.

**The honest trade:** Supabase would be faster to build — database, auth, realtime and storage in one dashboard, with Row Level Security (RLS) as a safety net. Choosing Neon + Better Auth means more code: auth screens, invitation emails, and live updates via polling or server-sent events instead of built-in realtime. Attachments are deferred. That is the price of ₹0 longevity, and it is worth paying.

Positioning stays fixed: Apex is **the Scrum Master's layer** — standup mode, sprint health, impediment tracking, SpecForge-style ticket readiness — not a Jira clone.

## Where Apex actually stands today

Verified from the repo `layyzee/apex-agile`:

- Next.js 16.4.6, React 19.3, Tailwind 4. `app/page.js` is 973 lines; `lib/db.js` is 1,197 lines using `node:sqlite`.
- 19 SQLite tables, with API routes for admin, ai, auth, automation, deployments, epics, fix-versions, issue-links, issues, pages, projects, releases, retro, service-desk, sprints, subtasks and team.
- A database file, `apex_agile.db`, is committed to the repo.
- On Vercel the SQLite file lives in `/tmp`: ephemeral, resets on cold start, and **shared** — every visitor can mutate every other visitor's demo data.
- No real authentication, no enforced role-based access control (RBAC). Sign-in is profile switching; roles are display only.
- The AI route is an open proxy: unauthenticated and unmetered.

The new full-suite UI revamp (dynamic, localStorage-backed demo) is the interface to port. This plan turns that demo into a product at ₹0: real accounts, isolated workspaces, enforced roles, durable data.

## Free tiers compared for ₹0 longevity

|  | Neon + Better Auth | Supabase Free | Clerk + Neon |
| --- | --- | --- | --- |
| Database | 1 GB Postgres | 500 MB Postgres | 1 GB (Neon) |
| Idle behaviour | Scales to zero, wakes | **Pauses after 1 idle week** | Scales to zero |
| Auth | Own DB, no user cap | 50,000 MAU included | 50,000 retained users |
| Organisations | Plugin, unlimited members | Model it yourself | 20 members per org cap |
| Custom roles | Yes, free | Model it yourself | $100/mo B2B add-on |
| Realtime | Polling / SSE, build it | Included | Build it |
| File storage | Deferred | 1 GB included | Deferred |
| Backups | Own scheduled export | None on Free | Own scheduled export |
| Build effort | Highest | Lowest | Medium |
| ₹0 lifespan | Longest | Until first quiet week | Until org #101 or member #21 |

Supabase Free is genuinely generous — 500 MB database, 50,000 monthly active users (MAU), 1 GB storage, realtime — but the inactivity pause and zero backups are structural risks for a product demo that must always open. Clerk Hobby is free to 50,000 retained users and 100 organisations, but caps organisations at 20 members with Admin/Member roles only; custom roles need the $100/month B2B add-on. Neon Free's 100 CU-hours a month is ample for an issue tracker that sleeps when nobody is using it, and Better Auth removes auth pricing from the equation permanently.

## Living with free-tier limits, honestly

**Cold starts.** Neon compute sleeps when idle, so the first request after a quiet spell waits for wake-up. The UI handles this gracefully: skeleton loading, a plain "waking up the workspace" state if it takes more than a moment, and automatic retry with backoff. No fake spinner theatre, no error page.

**Demo fallback.** The public demo workspace also ships as a static, read-only snapshot bundled with the site. If the database is waking or unreachable, visitors still see a living product, clearly labelled as a demo snapshot. The real demo workspace in the database takes over once it responds.

**No keep-alive abuse.** No cron pings, no dummy traffic to dodge inactivity rules — on any provider. The architecture assumes sleeping infrastructure and behaves well anyway. That keeps every account in good standing.

**No provider backups.** Free tiers do not back up your data, so Apex backs up its own: a scheduled export script dumps the database (or exports every workspace as JSON/CSV) to storage Balaji controls, on a weekly rhythm, with a restore drill before launch and quarterly after. An untested backup is a rumour; the drill is part of the plan.

**Vercel Hobby is non-commercial.** Apex stays on Hobby while it is a portfolio product and free beta. The day it charges money, Vercel Pro ($20/seat/month) is the first paid trigger — budgeted from revenue, not from pocket.

**Email on free tier.** Magic links and invitations need transactional email. Resend's free tier covers early volume; sending limits and domain verification are checked at setup time, and the app queues and retries rather than dropping invitations silently. If email limits bite before revenue, Google sign-in still works and invitations can be shared as copyable links.

**Attachments deferred.** No file storage at ₹0 means issues link out to files hosted elsewhere. This is stated in the UI, not hidden. Storage returns when revenue does.

## Tenancy model: the workspace is the wall

One rule governs everything: **every tenant-owned row carries a `workspace_id`, and no query ever runs without it.**

```text
Better Auth tables (user, session, account, verification)
  └─ profiles            one row per person
       └─ memberships    person + workspace + role
            └─ workspaces (organisations)
                 └─ projects
                      ├─ sprints, epics, releases, fix versions
                      ├─ issues → subtasks, links, comments
                      ├─ pages, retros, service-desk tickets
                      └─ automation rules, deployments
```

A user can belong to many workspaces with a different role in each. Projects belong to exactly one workspace. Issues, sprints and everything below carry `workspace_id` directly on the row — denormalised on purpose, so every query filters on one indexed column instead of joining up the tree.

### Roles

| Role | Can do |
| --- | --- |
| `owner` | Everything, including delete workspace and transfer ownership |
| `admin` | Members, roles, projects, settings, integrations |
| `scrum_master` | Sprints, board, standup, reports, impediments |
| `developer` | Create and edit issues, comment, move cards |
| `qa` | Create and edit issues, verify, comment, move cards |
| `viewer` | Read only |

Developer and QA start with the same permissions; they split only if a real user asks. Viewer is for stakeholders who should see sprint health without touching the board.

### Authentication

- **Magic link email** as the primary method: no passwords to store, reset or leak.
- **Google sign-in** as the second method, since most orgs live on Google Workspace. It also keeps sign-in working even if email sending hits a free-tier limit.
- Sessions are database-backed via Better Auth with secure, httpOnly cookies. Sessions can be revoked server-side — important when someone leaves an organisation.
- Later, free via Better Auth plugins when needed: passkeys and two-factor authentication. SAML single sign-on (SSO) waits for an enterprise customer who asks for it.

### Invitations

1. Owner or admin enters an email and picks a role.
2. Apex creates an `invitations` row with a random token, 7-day expiry and status `pending`, and emails a link (with a copyable-link fallback).
3. The invitee signs in with that email and accepts.
4. Acceptance runs server-side: signed-in email must match the invitation, then the membership is created and the invitation marked accepted. Memberships cannot be forged from the client.
5. Admins can revoke pending invitations; expired ones stop working automatically.

## Authorisation without the RLS safety net

Supabase's Row Level Security would have enforced tenancy inside Postgres. On Neon + Better Auth, enforcement lives in the application — so it is built like it matters:

**One data-access layer.** All database access goes through a single module whose functions require a `workspaceId` argument. Route handlers never write raw queries. A query without a workspace scope cannot be expressed, which removes the most common leak by construction.

**Every route checks, in order:** valid session → membership in the requested workspace → role allowed for this action → input validation. Failures return clean 401/403/404 responses; a workspace you do not belong to looks identical to one that does not exist.

**Role rules that protect the workspace:** only owners can grant the owner role or delete the workspace, so an admin cannot promote themselves. Removing a member revokes their sessions for that workspace immediately.

**Isolation tests are a release gate.** Automated tests create two workspaces and prove user A cannot read, update, delete or confirm the existence of workspace B's issues, projects, pages and tickets through any route. A red isolation test blocks the deploy. If revenue later funds a move to a setup with database-level RLS, these tests carry over unchanged.

For reference, the policy logic those tests enforce, in SQL-ish pseudocode:

```sql
-- read: any member of the row's workspace
can_read(row)  := exists (select 1 from memberships
                    where workspace_id = row.workspace_id
                      and user_id = current_user)
-- write: contributors only; viewers never write
can_write(row) := exists (select 1 from memberships
                    where workspace_id = row.workspace_id
                      and user_id = current_user
                      and role in ('owner','admin','scrum_master',
                                   'developer','qa'))
-- delete: owner, admin, scrum_master
can_delete(row):= role in ('owner','admin','scrum_master')
```

## Schema outline and SQLite migration

Phase 0 freezes the exact list of the 19 existing tables from `lib/db.js`. The mapping pattern is fixed:

| Existing (SQLite) | New (Postgres) | Change |
| --- | --- | --- |
| projects | projects | Add `workspace_id`, UUID id |
| issues, subtasks | issues (parent_id) | Merge subtasks into issues |
| sprints, epics | sprints, epics | Add `workspace_id` |
| issue-links | issue_links | Add `workspace_id` |
| releases, fix-versions | releases, fix_versions | Add `workspace_id` |
| pages, retro | pages, retros | Add `workspace_id`, author |
| service-desk | service_tickets | Add `workspace_id`, SLA fields |
| automation, deployments | automation_rules, deployments | Add `workspace_id` |
| team | memberships + profiles | Split identity from role |
| admin / audit data | audit_log | Append-only, workspace-scoped |
| — | workspaces, invitations | New |
| — | notifications | New, derived from events |
| — | ai_usage | New, per-workspace metering |
| — | Better Auth tables | user, session, account, verification |

Type changes are mechanical: integer ids become UUIDs, text timestamps become `timestamptz`, JSON text becomes `jsonb`, boolean integers become real booleans. Every tenant table gets an index on `workspace_id`; hot paths get composite indexes such as `(workspace_id, project_id, status)`. Migrations live in the repo and run against Neon branches for preview deployments — branching is part of Neon's free offering and keeps production data out of testing.

**Demo data, done honestly.** A seeded demo workspace exists so visitors see a living product, read-only for guests and labelled as demo data, with the static snapshot as fallback while the database wakes. Signed-up users get their own empty workspace, an onboarding checklist, and an optional "load sample project" that copies seed data into *their* workspace. Nobody edits shared data ever again.

**Migration order** (module by module, each behind its own pull request):

1. Workspaces, profiles, memberships, invitations.
2. Projects, then issues with subtasks and links — the core loop.
3. Sprints, backlog, board ordering.
4. Epics, releases, fix versions, timeline.
5. Pages, retros, service desk.
6. Automation, deployments, admin and audit.
7. Notifications and reports derived from real events.

The old SQLite code is deleted only after its replacement passes isolation tests. No big-bang rewrite.

## AI, integrations and imports at ₹0

**AI features are bring-your-own-key (BYO-key) with a server proxy.** The workspace owner pastes their own Groq (or other provider) key into workspace settings; it is stored encrypted server-side and never returned to the browser. Requests go through an authenticated Apex route that checks membership, enforces a per-workspace daily quota, logs usage to `ai_usage`, and rate-limits per user. No key, no AI — and no open proxy for strangers to burn. Apex itself spends ₹0 on inference.

**GitHub integration** comes after the core is stable: OAuth app, link a repository to a project, real pull request status on issues. Until it ships, the Code page keeps saying "GitHub not connected" — no fake pull requests, ever.

**Jira CSV import** is the adoption feature: organisations will not retype tickets. A guided importer maps Jira export columns to Apex fields, previews the result, and imports into a chosen project with a rollback option.

## Cost table: ₹0 now, paid only from revenue

| Stage | Neon | Better Auth | Vercel | Email | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Building, 0 orgs | ₹0 Free | ₹0 | ₹0 Hobby | ₹0 free tier | **₹0/mo** |
| Free beta, ~10 orgs | ₹0 Free | ₹0 | ₹0 Hobby | ₹0 free tier | **₹0/mo** |
| ~100 orgs, still free beta | ₹0 Free* | ₹0 | ₹0 Hobby | ₹0 free tier* | **₹0/mo** |

\* Within free limits: 1 GB database, 100 CU-hours/month, email sending caps. An issue tracker's data is small; 100 small orgs fit if attachments stay deferred and queries stay indexed. Usage is watched in the Neon dashboard, and approaching a limit is a signal, not a surprise bill — free tiers stop or slow down rather than charging.

**Paid triggers, in order, each funded by revenue:**

1. **First paying customer → Vercel Pro, $20/seat/month.** Hobby is non-commercial; charging money requires Pro. This is a compliance trigger, not a capacity one.
2. **Database or compute pressure → Neon Launch**, usage-based at $0.106 per CU-hour and $0.35 per GB-month, no minimum. A small always-awake database lands in the low tens of dollars.
3. **Email volume → paid Resend tier**, when invitation and digest volume outgrows the free cap.
4. **Attachments demanded by customers → object storage**, priced then, with per-workspace quotas.
5. **Enterprise SSO demanded → evaluate then.** Better Auth's SSO plugin keeps this in your own stack.

Nothing on this list is bought in advance, on hope, or on a credit card "just in case".

## Phases, deliverables and acceptance criteria

### Phase 0 — Port the revamped UI into the repo

- New branch in `layyzee/apex-agile`; revamp UI ported as components, data behind one interface so localStorage can be swapped for the API.
- Exact 19-table inventory frozen from `lib/db.js`; committed `apex_agile.db` removed from the repo.
- **Done when:** the revamp runs from the repo, matches the approved mockup, and no screen reads localStorage directly.

### Phase 1 — Neon schema and Better Auth

- Neon project, Postgres schema as repo migrations, Better Auth with magic link and Google sign-in, database sessions, graceful wake/retry states in the UI.
- **Done when:** sign up, sign in and sign out work; signed-out requests get 401; the app survives a cold database wake without an error page.

### Phase 2 — Workspaces, invitations and roles

- Create workspace, invite by email with role (copyable-link fallback), accept/revoke, member list, role changes, workspace switcher.
- **Done when:** a second person joins with the role chosen for them, a viewer cannot write, and an admin cannot promote themselves to owner — proven by tests.

### Phase 3 — API migration, module by module

- Projects and issues first, then sprints/board, epics/releases, pages/retros/service desk, automation/deployments/admin. Each module: routes with session, membership and role checks through the single data-access layer; UI on real data; SQLite path deleted.
- **Done when:** two accounts in two workspaces run a full sprint cycle — create, plan, move, complete, report — with zero shared or lost data across reloads and cold starts.

### Phase 4 — Live updates, notifications and email

- Board, comments and standup flags refresh for teammates via polling with sensible intervals (paused on hidden tabs to protect the compute budget) or server-sent events where they fit. Honest near-live, labelled as such.
- Notifications generated from real events: assignment, mention, blocker, sprint events.
- Transactional email via Resend free tier: invitations, mentions, weekly sprint digest, with queue-and-retry on limits.
- **Done when:** moving a card in one browser appears in a second browser in the same workspace within seconds, a user in another workspace sees nothing, and an invitation email actually arrives.

### Phase 5 — Hardening on free tools

- Scheduled own-data export running weekly; restore drill completed and documented.
- Rate limits on auth, invitation and AI routes; input validation everywhere; security headers; dependency updates.
- Error tracking and uptime checks on free tiers (limits verified at setup); audit log visible to workspace admins.
- Load sanity check: seed a workspace with a few thousand issues; board and reports stay fast; Neon usage dashboard reviewed against free limits.
- **Done when:** the restore drill succeeds, isolation and role tests run in CI on every pull request, and a production error reaches Balaji before a user reports it.

### Phase 6 — Free-beta launch checklist

- Landing page with honest copy: what Apex does, who it is for, demo link with snapshot fallback. No invented metrics, no fake logos.
- Privacy policy, terms, workspace data export (CSV/JSON), account deletion that actually deletes.
- Jira CSV import shipped or explicitly scheduled; GitHub labelled honestly until real.
- Support email monitored; a plain status note process for outages and cold-start slowness.
- **Done when:** a stranger can discover Apex, try the demo, sign up, invite their team, import or create a project and run a sprint — at ₹0/month total running cost.

## Who does what

**Balaji does** (only things that need the account owner):

- Create the Neon, Vercel and Resend accounts and projects.
- Paste environment variables into the Vercel and Neon dashboards directly. Keys and connection strings never go in chat, never in the repo, never in screenshots.
- Approve pull requests and make the product calls: roles, copy, what ships.
- Run or confirm the weekly export and the restore drill.

**Chiku does:**

- All code: schema migrations, auth wiring, API routes, data-access layer, UI port, tests.
- Pull requests per module with isolation-test results attached.
- Documentation: setup runbook, export/restore procedure, free-tier usage watchlist.

## Risks, stated plainly

- **Free-tier limits change.** Providers have cut free plans before. Mitigation: standard Postgres, auth in your own database, exports you control — leaving any provider is a weekend migration, not a rescue operation.
- **Cold-start slowness.** First request after idle waits for Neon to wake. Mitigation: skeleton states, retry with backoff, demo snapshot fallback. No keep-alive abuse.
- **Compute budget.** 100 CU-hours a month is generous for a sleeping issue tracker but polling can burn it. Mitigation: pause polling on hidden tabs, back off when idle, watch the dashboard.
- **Authorisation bugs.** Without database-level RLS, one missed check can leak across workspaces. Mitigation: single data-access layer that requires `workspace_id`, isolation tests as a deploy gate.
- **No provider backups.** Mitigation: scheduled own-data export plus restore drills. The risk window is one week of data, shrinking if exports run more often.
- **Email deliverability on free tier.** Shared sending reputation can land invitations in spam. Mitigation: copyable invitation links, Google sign-in, domain verification when a domain is available.
- **Scope creep.** Apex already has a full suite of modules. The backend phase adds no new modules; it makes existing ones real. New features queue behind Phase 6.
- **Vercel Hobby terms.** Non-commercial only. The free beta is fine; charging money triggers Pro, funded by that revenue.

## Sources

- Supabase free tier limits and pausing: [Socket Journal](https://socketjournal.com/supabase-free-tier/)
- Clerk pricing, organisation caps and B2B add-on: [Clerk pricing](https://clerk.com/pricing)
- Neon plans, free limits and Launch rates: [Neon plans documentation](https://neon.com/docs/introduction/plans)
- Better Auth vs Auth.js and the maintainers' recommendation: [DevCurator](https://www.devcurator.com/compare/authjs-vs-better-auth/)

Prices and limits checked December 2026. Free tiers change; verify on the provider's page before committing a launch date to them.
