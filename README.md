<div align="center">

<a href="https://apex-agile.vercel.app"><img src="assets/header.svg" width="100%" alt="Apex Agile" /></a>

[![Live](https://img.shields.io/badge/Live-apex--agile.vercel.app-0d9488?style=for-the-badge&logo=vercel&logoColor=white)](https://apex-agile.vercel.app)
[![Stack](https://img.shields.io/badge/Next.js_16-React_19-0f172a?style=for-the-badge&logo=nextdotjs&logoColor=white)](#stack)
[![Cost](https://img.shields.io/badge/Runs_on-₹0_free_tiers-0f172a?style=for-the-badge)](#honest-status)

</div>

A sprint workspace for Scrum teams, built by a Scrum Master. Board, backlog, sprints, reports and docs in one calm place — metrics counted from your own issues, nothing invented.

## What it does

- **Board, backlog, issues, sprints** — drag to move, WIP limits, one-button filters, standup mode
- **Reports that drill down** — burndown, velocity, cumulative flow and priority, all derived from the same issue data; click a chart to see the work behind it
- **Pages** — planning notes and retros beside the work, linked to issues
- **Roles, enforced on the server** — owner, admin, scrum master, developer, QA, viewer
- **Invites** — 7-day invite links with role, members and pending list in Admin
- **Jira CSV import** — file, paste, or sample, with imported count
- **Keyboard first** — Cmd+K search, C to create, j/k to move, ? for shortcuts
- **Accounts & workspaces** — sign in and your workspace syncs to Neon; signed out, a labelled demo runs in your browser only
- **Public demo account** — `demo@apexagile.app` / `demo12345`, seeded with 5 projects, 25 sprints and 130 issues plus pages, service, incidents and automation in its own demo workspace (resettable from Settings)

## Public pages

- [`/pricing`](https://apex-agile.vercel.app/pricing) — Free today; planned India-first packaging for IT-services teams, agencies and startups (Starter ₹299 / Growth ₹599 / Business ₹999 per user/month, annual estimate, + GST; client viewer guests free). **Mock checkout only:** Settings → Setup lab demos Razorpay/Stripe, storage, GitHub/Slack, backups and SSO with clear Mock badges; no real provider is connected, no card is collected and plan limits are soft warnings, never hard blocks.
- [`/docs`](https://apex-agile.vercel.app/docs) — getting started, roles, backlog/sprints, reports, service, incidents, automation, Jira CSV import, self-serve JSON/CSV export (write roles), audit log and backup guidance and support.
- [`/status`](https://apex-agile.vercel.app/status) — live browser probe of `/api/health` showing the raw result; no third-party uptime monitor or SLA yet.
- [`/privacy`](https://apex-agile.vercel.app/privacy) · [`/terms`](https://apex-agile.vercel.app/terms) — plain-language **drafts, labelled not legal advice**, pending legal review before any paid launch.

Support: workspace admin first for access/roles, then balajinia@gmail.com (best-effort email, no SLA).

## Honest status

Working product, still hardening — not a finished SaaS yet.

- Signed-in issues, pages, invites and roles sync to Neon and are enforced server-side.
- Sprint assignment, WIP settings, comments and notifications still use a browser-local overlay in places; they are not yet shared across devices.
- No invented metrics, no customer logos we don't have, no fake integrations, no fake checkout.
- Zero budget by design: Vercel Hobby + Neon Free + Neon Auth. No card on file.

## Stack

Next.js 16 · React 19 · Tailwind CSS 4 · Neon Postgres (free tier) · Neon Auth · Vercel

## Run locally

```bash
npm install
npm run dev   # http://localhost:3004
```

Demo mode works with no environment variables. Accounts/board sync need Neon + Neon Auth env vars configured.

---

<div align="center">

Built by **[Balaji Palani](https://github.com/layyzee)** — Senior Scrum Master who still reads the code.<br/>
[🖥️ Balaji OS portfolio](https://layyzee.github.io/) · [💼 LinkedIn](https://www.linkedin.com/in/balajipalani92)

</div>
