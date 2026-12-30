// Public docs / help page. Self-contained: inline styles + CSS vars from
// globals.css only. Copy describes what the app does today and labels
// roadmap items labelled as roadmap, not features.

export const metadata = {
  title: "Docs & help — Apex Agile",
  description:
    "Getting started with Apex Agile: workspaces and roles, backlog and sprints, reports, service desk, incidents, automation, Jira CSV import, export and backup guidance, and how to get support.",
};

const CSS = `
.pub-wrap{max-width:1120px;margin:0 auto;padding:20px 20px 72px}
.pub-nav{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;border:1px solid var(--border);border-radius:999px;background:var(--surface);backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);position:sticky;top:10px;z-index:20}
.pub-brand{display:inline-flex;align-items:center;gap:8px;font-weight:700;letter-spacing:-.02em;color:var(--text);text-decoration:none;padding:4px 8px}
.pub-dot{width:22px;height:22px;border-radius:999px;background:var(--accent);color:var(--on-accent);display:grid;place-items:center;font-size:12px;font-weight:800}
.pub-links{display:flex;flex-wrap:wrap;gap:4px;margin-left:auto}
.pub-links a{color:var(--dim);text-decoration:none;font-size:14px;font-weight:550;padding:7px 12px;border-radius:999px}
.pub-links a:hover{color:var(--text);background:var(--surface-solid)}
.pub-links a[aria-current="page"]{color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,var(--surface-solid));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 28%,transparent)}
.pub-hero{padding:48px 8px 8px;max-width:780px}
.pub-eyebrow{display:inline-flex;padding:4px 12px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 35%,transparent);color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--surface-solid));font-size:12px;font-weight:650}
.pub-h1{font-size:clamp(32px,5vw,48px);line-height:1.1;letter-spacing:-.03em;margin:16px 0 12px;font-weight:700}
.pub-sub{color:var(--dim);font-size:16.5px;line-height:1.65;margin:0}
.pub-layout{display:grid;grid-template-columns:230px minmax(0,1fr);gap:36px;margin-top:36px;align-items:start}
.pub-toc{position:sticky;top:86px;border:1px solid var(--border);border-radius:16px;background:var(--surface-solid);padding:14px}
.pub-toc h2{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--dim);margin:2px 8px 10px}
.pub-toc a{display:block;color:var(--dim);text-decoration:none;font-size:14px;font-weight:550;padding:7px 10px;border-radius:999px}
.pub-toc a:hover{color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--surface-solid))}
.pub-doc section{scroll-margin-top:96px;border:1px solid var(--border);border-radius:18px;background:var(--surface-solid);padding:26px 28px;margin-bottom:18px}
.pub-doc h2{font-size:22px;letter-spacing:-.02em;margin:0 0 10px}
.pub-doc h3{font-size:16px;margin:20px 0 6px}
.pub-doc p,.pub-doc li{color:var(--dim);line-height:1.7;font-size:15px}
.pub-doc p{margin:0 0 12px}
.pub-doc p:last-child{margin-bottom:0}
.pub-doc strong{color:var(--text)}
.pub-doc ul,.pub-doc ol{margin:0 0 12px;padding-left:22px;display:grid;gap:6px}
.pub-doc a{color:var(--accent)}
.pub-doc code{font-family:var(--font-mono,ui-monospace,monospace);font-size:13px;background:color-mix(in srgb,var(--accent) 10%,var(--surface-solid));border:1px solid var(--border);border-radius:6px;padding:1px 6px;color:var(--text)}
.pub-table-wrap{overflow-x:auto;margin:12px 0}
.pub-table{border-collapse:collapse;width:100%;min-width:520px;font-size:14px}
.pub-table th,.pub-table td{padding:10px 12px;text-align:left;border-bottom:1px solid var(--border);vertical-align:top;line-height:1.55;color:var(--dim)}
.pub-table th{color:var(--text);font-weight:700}
.pub-table td:first-child{color:var(--text);font-weight:600;white-space:nowrap}
.pub-callout{border:1px solid color-mix(in srgb,var(--accent) 35%,transparent);background:color-mix(in srgb,var(--accent) 8%,var(--surface-solid));border-radius:14px;padding:14px 16px;margin:14px 0}
.pub-callout p{margin:0}
.pub-foot{margin-top:56px;padding-top:22px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:10px 22px;color:var(--dim);font-size:13.5px}
.pub-foot a{color:var(--dim);text-decoration:none}
.pub-foot a:hover{color:var(--accent)}
@media(max-width:860px){.pub-layout{grid-template-columns:minmax(0,1fr)}.pub-toc{position:static}.pub-doc section{padding:22px 20px}}
`;

const NAV = [
  ["/pricing", "Pricing"],
  ["/docs", "Docs"],
  ["/status", "Status"],
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
];

const TOC = [
  ["getting-started", "Getting started"],
  ["roles", "Workspaces & roles"],
  ["backlog-sprints", "Backlog & sprints"],
  ["reports", "Reports"],
  ["service", "Service desk"],
  ["incidents", "Incidents"],
  ["automation", "Automation"],
  ["import-export", "Import, export & backups"],
  ["keyboard", "Keyboard"],
  ["known-limits", "Known limits"],
  ["support", "Support"],
];

export default function DocsPage() {
  return (
    <main className="pub-wrap">
      <style>{CSS}</style>
      <nav className="pub-nav" aria-label="Public pages">
        <a className="pub-brand" href="/">
          <span className="pub-dot" aria-hidden="true">A</span> Apex Agile
        </a>
        <div className="pub-links">
          {NAV.map(([href, label]) => (
            <a key={href} href={href} aria-current={href === "/docs" ? "page" : undefined}>
              {label}
            </a>
          ))}
          <a href="/">Open app</a>
        </div>
      </nav>

      <header className="pub-hero">
        <span className="pub-eyebrow">Docs &amp; help</span>
        <h1 className="pub-h1">Run the sprint. Skip the status meeting.</h1>
        <p className="pub-sub">
          Apex keeps board, backlog, sprints, reports, Pages, service and incidents in one calm
          workspace, with metrics counted from your own issues. This page explains how each part
          works today — including the honest limits.
        </p>
      </header>

      <div className="pub-layout">
        <aside className="pub-toc" aria-label="On this page">
          <h2>On this page</h2>
          {TOC.map(([id, label]) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}
        </aside>

        <div className="pub-doc">
          <section id="getting-started">
            <h2>Getting started</h2>
            <ol>
              <li>
                <strong>Look around first.</strong> Signed out, the landing page offers a clearly
                labelled demo workspace that runs in your browser only — nothing you type there is
                saved to a server. There is also a public demo account shown in the app for a
                seeded, multi-project workspace; treat anything in it as public and resettable.
              </li>
              <li>
                <strong>Create your account and workspace.</strong> Sign up from the app, name your
                workspace (usually your company or team), and create your first project. Signed-in
                work syncs to the server, so your team sees the same board.
              </li>
              <li>
                <strong>Add work.</strong> Create issues from the board or backlog (press{" "}
                <code>C</code>), or import an existing backlog from Jira CSV — see{" "}
                <a href="#import-export">Import, export &amp; backups</a>.
              </li>
              <li>
                <strong>Invite your team — and your client.</strong> Admins send 7-day invite links
                with a role attached. Invite clients as <strong>viewer</strong> guests: they follow
                progress themselves, free, instead of asking you for updates.
              </li>
              <li>
                <strong>Plan the first sprint.</strong> Pull issues from the backlog into a sprint,
                set WIP limits on board columns, and start it. Reports light up from the same issue
                data — no separate reporting setup.
              </li>
            </ol>
            <div className="pub-callout">
              <p>
                <strong>Free today:</strong> there is no checkout and no card is collected. Planned
                paid packaging is on the <a href="/pricing">pricing page</a>, labelled as planned.
              </p>
            </div>
          </section>

          <section id="roles">
            <h2>Workspaces &amp; roles</h2>
            <p>
              A workspace is your company or team boundary; projects live inside it (one per client
              is the common agency pattern). Roles are enforced on the server, not just hidden in
              the UI — a viewer who tries to edit is refused by the API, not merely missing a
              button.
            </p>
            <div className="pub-table-wrap">
              <table className="pub-table">
                <thead>
                  <tr>
                    <th scope="col">Role</th>
                    <th scope="col">Typical person</th>
                    <th scope="col">Can do</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Owner</td>
                    <td>Founder / workspace creator</td>
                    <td>Everything, including workspace settings and members.</td>
                  </tr>
                  <tr>
                    <td>Admin</td>
                    <td>Delivery lead, ops</td>
                    <td>Manage members, invites, projects and settings.</td>
                  </tr>
                  <tr>
                    <td>Scrum master</td>
                    <td>Scrum master / PM</td>
                    <td>Run sprints and boards, edit and delete issues, manage flow.</td>
                  </tr>
                  <tr>
                    <td>Developer</td>
                    <td>Engineer</td>
                    <td>Create and update issues, move work across the board.</td>
                  </tr>
                  <tr>
                    <td>QA</td>
                    <td>Tester</td>
                    <td>Create and update issues, verify and move work.</td>
                  </tr>
                  <tr>
                    <td>Viewer (client guest)</td>
                    <td>Client, stakeholder</td>
                    <td>Read-only: board, sprints, reports and Pages. Always free.</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>
              Invite links expire after 7 days and carry the role you chose. Pending invites and
              current members are listed in Admin, so you can see who has access before a client
              review — check it the way you would check a meeting invite list.
            </p>
          </section>

          <section id="backlog-sprints">
            <h2>Backlog &amp; sprints</h2>
            <h3>Backlog</h3>
            <p>
              The backlog is the ordered list of work not yet in a sprint. Keep it groomed: clear
              titles, story points where your team uses them, priority set honestly. Imported Jira
              issues land here, so you can review before they touch a live sprint.
            </p>
            <h3>Sprints</h3>
            <ul>
              <li>Plan a sprint by pulling backlog issues in; watch planned points against your recent velocity (capacity) instead of guessing.</li>
              <li>Give the sprint a goal in plain words — it is what the client guest reads first.</li>
              <li>On the board, drag issues between columns. WIP limits flag a column that is over its limit: finish before starting more.</li>
              <li>Use standup mode for the daily: walk the board person by person instead of reading a spreadsheet aloud.</li>
              <li>Completed sprints feed velocity and capacity for the next plan. Unfinished work returns to the backlog — visibly, not silently.</li>
            </ul>
            <h3>Pages</h3>
            <p>
              Pages hold planning notes, decisions and retros beside the work, linkable to issues —
              so “why did we scope it this way?” has an answer that is not buried in chat.
            </p>
          </section>

          <section id="reports">
            <h2>Reports</h2>
            <p>
              Every chart is derived from your issues; Apex does not invent metrics. Click through
              a chart to see the work behind the number before you quote it to a client.
            </p>
            <ul>
              <li><strong>Burndown / burnup</strong> — remaining sprint points against the ideal line. A flat line early is scope or blockers, not “the team is slow”.</li>
              <li><strong>Velocity</strong> — committed vs done across completed sprints; use the recent average for capacity, not your best sprint ever.</li>
              <li><strong>Cumulative flow (CFD)</strong> — work in each status over time. A widening band is a pile-up; find the status where work waits.</li>
              <li><strong>Priority &amp; portfolio</strong> — where high-priority work sits, and health, velocity and altitude across every client project in one view.</li>
            </ul>
            <p>
              Reports need real history to mean anything: velocity appears after completed sprints,
              and a burndown needs an active sprint. Empty states say so rather than showing a fake
              chart.
            </p>
          </section>

          <section id="service">
            <h2>Service desk</h2>
            <p>
              Service is for client support work that arrives outside the sprint plan: requests,
              questions and small fixes. Triage incoming requests, convert the real ones into
              tracked issues, and keep the rest visible instead of letting them live in someone’s
              inbox. For agencies, the habit that matters is simple: if a client asked for it, it
              exists as an item someone owns — not as a WhatsApp message from Tuesday.
            </p>
          </section>

          <section id="incidents">
            <h2>Incidents</h2>
            <p>
              Incidents track production problems separately from planned work, so an outage does
              not quietly eat the sprint. Log the incident, its severity and status, link the fix
              issues, and close it with what actually happened. When a client asks “how many
              incidents this quarter?”, the answer comes from records, not memory. For Apex’s own
              availability, see the <a href="/status">status page</a>.
            </p>
          </section>

          <section id="automation">
            <h2>Automation</h2>
            <p>
              Automation rules handle the repetitive bookkeeping — the kind of “when this moves,
              update that” work nobody should do by hand. Start small: one rule, watch it for a
              sprint, then add the next. Rules that surprise the team get switched off, so name
              each rule for what it does in plain words. Planned plan caps on automation runs are
              listed on the <a href="/pricing">pricing page</a>; they are not enforced today.
            </p>
          </section>

          <section id="import-export">
            <h2>Import, export &amp; backups</h2>
            <h3>Import from Jira (CSV)</h3>
            <ol>
              <li>In Jira, export the project or filter to CSV.</li>
              <li>In Apex, an owner/admin opens <strong>Admin → Import from Jira (CSV)</strong> (or ⌘K → “Import from Jira CSV”), previews the mapping, then imports. Viewer/guest roles cannot import; the server refuses write attempts from read-only roles.</li>
              <li>Check the imported count Apex reports, then review the issues in the backlog before pulling them into a sprint.</li>
            </ol>
            <p>
              Keep your original Jira CSV. It is your pre-migration snapshot and the fastest way
              to re-import if a mapping looks wrong.
            </p>
            <h3>Export &amp; backups</h3>
            <p>
              Self-serve export is live: open <strong>Settings → Data</strong> (or ⌘K → “Export workspace”)
              for JSON (workspace, projects, sprints, issues, pages, members and suite data) or CSV (issues).
              Export needs a write role; viewer/client-guest roles are read-only and the server refuses their export.
              Every server export is recorded in the audit log (Settings → Audit log, filterable by action).
            </p>
            <ul>
              <li>Exports are capped for safety and labelled if truncated; keep the downloaded file somewhere you control.</li>
              <li>Before any big change (bulk import, restructuring projects, removing members), keep your source files — Jira CSVs, sprint plans, retro Pages copied somewhere you control.</li>
              <li>Do not use the public demo account for real client work: it is shared, seeded and resettable.</li>
              <li>Settings → Setup lab includes clearly labelled mock storage, GitHub/Slack, backup/restore, payments and SSO flows; they run only in your browser and do not connect real services. Apex runs on free tiers with no paid backup SLA today. If your client contract requires guaranteed backup/retention terms, tell us before you rely on Apex for that work — see <a href="/status">status</a> and the <a href="/terms">terms draft</a>.</li>
            </ul>
          </section>

          <section id="keyboard">
            <h2>Keyboard</h2>
            <ul>
              <li><code>⌘K</code> / <code>Ctrl+K</code> — search and jump</li>
              <li><code>C</code> — create an issue</li>
              <li><code>j</code> / <code>k</code> — move through lists</li>
              <li><code>?</code> — full shortcut list inside the app</li>
            </ul>
          </section>

          <section id="known-limits">
            <h2>Known limits</h2>
            <p>
              Apex is a working product still hardening, not a finished SaaS. In particular, some
              things (sprint assignment details, WIP settings, comments and notifications in
              places) still use a browser-local overlay and may not be shared across devices yet,
              while signed-in issues, Pages, invites and roles sync server-side. There is no paid
              plan, no SLA and no third-party uptime guarantee today. If something looks wrong,
              check <a href="/status">status</a> first, then tell us — a screenshot and the
              workspace name help more than “it broke”.
            </p>
          </section>

          <section id="support">
            <h2>Support</h2>
            <ol>
              <li><strong>Your workspace admin first</strong> for access, roles and invites — they can fix most “I can’t see/edit” issues in Admin.</li>
              <li>
                <strong>Email</strong> <a href="mailto:balajinia@gmail.com">balajinia@gmail.com</a>{" "}
                for product help, billing questions (planned plans) and privacy
                requests. Include your workspace name, the email you signed up with, and what you
                expected vs what happened.
              </li>
            </ol>
            <p>
              Support is best-effort email from a small team — there is no 24×7 desk and no SLA
              today, and we would rather say that plainly than sell you a ticket queue. Never email
              your password; we will never ask for it.
            </p>
          </section>
        </div>
      </div>

      <footer className="pub-foot">
        <span>Apex Agile — built in India, runs on ₹0 free tiers today.</span>
        <a href="/pricing">Pricing</a>
        <a href="/docs">Docs</a>
        <a href="/status">Status</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="mailto:balajinia@gmail.com">balajinia@gmail.com</a>
      </footer>
    </main>
  );
}
