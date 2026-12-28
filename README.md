<div align="center">

<a href="https://apex-agile.vercel.app"><img src="assets/header.svg" width="100%" alt="Apex Agile" /></a>

[![Live](https://img.shields.io/badge/Live-apex--agile.vercel.app-0d9488?style=for-the-badge&logo=vercel&logoColor=white)](https://apex-agile.vercel.app)
[![Stack](https://img.shields.io/badge/Next.js_16-React_19-0f172a?style=for-the-badge&logo=nextdotjs&logoColor=white)](#stack)
[![Cost](https://img.shields.io/badge/Runs_on-₹0_free_tiers-0f172a?style=for-the-badge)](#honest-status)

</div>

A sprint workspace for Scrum Masters, built by one. When off-the-shelf tools left gaps in standups, refinement and release notes, I built the replacement — and kept the numbers honest.

## ✨ What it does

- **Board, backlog, sprints, epics** — issues with subtasks, comments, links and labels
- **JQL-style filters** (`blocked = true`, `points >= 8`, `type = 'bug'`) with saved views
- **Standup mode** — walk the board person by person, with a timer and blocker flagging in the call
- **Reports from your own data** — velocity (completed sprints only), burndown, flow, workload
- **Releases** with a CAB notes template you fill in — it does not invent rollback plans
- **Pages, retro board, service desk queue, admin/RBAC view, audit log**
- **Cmd+K palette**, keyboard shortcuts, dark mode, mobile bottom nav
- **Accounts & workspaces** — sign in and your workspace is created automatically; the board syncs to it
- **Invites** — 7-day invite links with a members/pending list
- **Jira CSV import** — bring your existing backlog with you (file, paste, or sample)

## 🧭 Honest status

Working product, still hardening — not a finished SaaS yet.

- Signed in, board data syncs to your Neon workspace. Signed out, you get a demo that lives in your browser.
- Some modules beyond the board still run on local data while they migrate.
- No fake integrations: GitHub shows "not connected" until it really is. PRs can be linked by hand.
- Every number on screen is counted from the data in front of you. No made-up metrics.
- Zero budget by design: Vercel Hobby + Neon Free + Better Auth. No card on file.

## 🛠️ Stack

Next.js 16 · React 19 · Tailwind CSS 4 · Neon Postgres (Singapore, free tier) · Better Auth · Vercel

## ▶️ Run locally

```bash
npm install
npm run dev   # http://localhost:3004
```

Demo mode works with no environment variables. Accounts/board sync need Neon + Better Auth env vars configured.

---

<div align="center">

Built by **[Balaji Palani](https://github.com/layyzee)** — Senior Scrum Master who still reads the code.<br/>
[🖥️ Balaji OS portfolio](https://layyzee.github.io/) · [💼 LinkedIn](https://www.linkedin.com/in/balajipalani92)

</div>
