# Apex Agile

A sprint workspace for Scrum Masters, built by Balaji Palani.

Live: https://apex-agile.vercel.app

## What it does

- Board, backlog, sprints, epics, issues with subtasks, comments, links, labels
- JQL-style filters (`blocked = true`, `points >= 8`, `type = 'bug'`) with saved views
- Standup mode: walk the board person by person, timer, flag blockers in the call
- Reports from your own data: velocity (completed sprints only), burndown, flow, workload
- Releases with a CAB notes template you fill in — it does not invent rollback plans
- Pages + retro board, service desk queue, admin/RBAC view, audit log
- Cmd+K palette, keyboard shortcuts, dark mode, mobile bottom nav

## Honest status

This is a working demo, not a finished SaaS product yet.

- Demo data lives in your browser (localStorage). Nothing you type is sent to a server.
- Accounts are being built on Neon Postgres + Better Auth (free tier). The tenancy
  schema is live; sign-in and workspace-scoped data are the next phase.
- No fake integrations: GitHub shows "not connected" until it really is. PRs can be
  linked by hand.
- Every number on screen is counted from the data in front of you. No made-up metrics.

## Stack

Next.js 16, React 19, Tailwind CSS 4. Hosted on Vercel (Hobby).
Database/auth: Neon Free (Singapore) + Managed Better Auth.
Zero budget by design: free tiers only, no card on file.

## Run locally

```bash
npm install
npm run dev
```

## Roadmap

See BACKEND_PLAN.md — phased plan from demo to real multi-workspace product,
with tenant-isolation tests as a deploy gate.
