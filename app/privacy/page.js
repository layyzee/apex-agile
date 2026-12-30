// Public privacy page — DRAFT, labelled as such. Self-contained:
// inline styles + CSS vars from globals.css only.

export const metadata = {
  title: "Privacy (draft) — Apex Agile",
  description:
    "Draft privacy notice for Apex Agile: what data the free workspace stores, where it is hosted, what is never sold, and how to ask for export or deletion. Not legal advice.",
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
.pub-doc{max-width:820px;margin-top:32px;border:1px solid var(--border);border-radius:18px;background:var(--surface-solid);padding:30px 32px}
.pub-doc h2{font-size:20px;letter-spacing:-.01em;margin:28px 0 8px}
.pub-doc h2:first-child{margin-top:0}
.pub-doc p,.pub-doc li{color:var(--dim);line-height:1.7;font-size:15px}
.pub-doc p{margin:0 0 12px}
.pub-doc ul{margin:0 0 12px;padding-left:22px;display:grid;gap:6px}
.pub-doc strong{color:var(--text)}
.pub-doc a{color:var(--accent)}
.pub-draft{border:1px solid color-mix(in srgb,var(--warn) 45%,transparent);background:color-mix(in srgb,var(--warn) 9%,var(--surface-solid));border-radius:14px;padding:14px 16px;margin-bottom:22px}
.pub-draft p{margin:0}
.pub-foot{margin-top:56px;padding-top:22px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:10px 22px;color:var(--dim);font-size:13.5px}
.pub-foot a{color:var(--dim);text-decoration:none}
.pub-foot a:hover{color:var(--accent)}
@media(max-width:640px){.pub-doc{padding:22px 20px}}
`;

const NAV = [
  ["/pricing", "Pricing"],
  ["/docs", "Docs"],
  ["/status", "Status"],
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
];

export default function PrivacyPage() {
  return (
    <main className="pub-wrap">
      <style>{CSS}</style>
      <nav className="pub-nav" aria-label="Public pages">
        <a className="pub-brand" href="/">
          <span className="pub-dot" aria-hidden="true">A</span> Apex Agile
        </a>
        <div className="pub-links">
          {NAV.map(([href, label]) => (
            <a key={href} href={href} aria-current={href === "/privacy" ? "page" : undefined}>
              {label}
            </a>
          ))}
          <a href="/">Open app</a>
        </div>
      </nav>

      <header className="pub-hero">
        <span className="pub-eyebrow">Privacy · draft</span>
        <h1 className="pub-h1">Your client work is not our product.</h1>
        <p className="pub-sub">
          Apex is a free workspace today. This page explains, in plain words, what data it stores,
          where, and how to get it back or deleted.
        </p>
      </header>

      <article className="pub-doc">
        <div className="pub-draft" role="note">
          <p>
            <strong>Draft — not legal advice.</strong> This is a plain-language draft privacy
            notice (last updated 30 December 2026) for a product still hardening. It has not been
            reviewed by a lawyer and does not replace advice for your own obligations, including
            under India’s Digital Personal Data Protection Act, 2023 or your client contracts. If
            anything here conflicts with a signed agreement, the signed agreement governs.
          </p>
        </div>

        <h2>1. What we collect</h2>
        <ul>
          <li><strong>Account data</strong> — the email address and name you sign up with, handled through our auth provider. We never see or store your password in plain text, and we will never ask you to email it.</li>
          <li><strong>Workspace content</strong> — projects, issues, sprints, Pages, service and incident records, comments and member roles that you and your team create. This is your data; we store it so the workspace works.</li>
          <li><strong>Invite data</strong> — email addresses or links used to invite members, and their assigned role, so access can be granted and audited in Admin.</li>
          <li><strong>Browser-local data</strong> — preferences such as theme, the signed-out demo workspace, and some in-progress settings are stored in your browser’s local storage. The demo does not send that content to our server.</li>
          <li><strong>Basic technical logs</strong> — our hosting providers keep standard server logs (for example IP address, request time and errors) to run and secure the service.</li>
        </ul>
        <p>
          We do not collect payment details: checkout is a labelled browser-only mock and no payment provider (Razorpay
          / Stripe) is connected today. If paid plans launch, this notice will be updated before
          any card or UPI details are handled, and payment data would be processed by the payment
          provider, not stored by Apex.
        </p>

        <h2>2. What we do not do</h2>
        <ul>
          <li>We do not sell personal data or workspace content.</li>
          <li>We do not use your client work to advertise to you or anyone else.</li>
          <li>We do not publish your workspace; viewer guests see only the workspace they were invited to.</li>
          <li>The public demo account is the exception by design: anything entered there is shared, seeded sample territory and may be reset. Do not put real client data in it.</li>
        </ul>

        <h2>3. Where data is hosted</h2>
        <p>
          Apex currently runs on free tiers: the app is hosted on <strong>Vercel</strong>, workspace
          data is stored in <strong>Neon Postgres</strong>, and sign-in is handled by{" "}
          <strong>Neon Auth</strong>. Those providers process data on our behalf to operate the
          service; their infrastructure may be outside India. If your client contract requires data
          residency in India or specific sub-processor terms, contact us before putting that work
          in Apex — today’s free setup may not meet it, and we would rather tell you now.
        </p>

        <h2>4. Why we process data</h2>
        <p>
          To provide the workspace you signed up for: authenticating you, enforcing roles,
          syncing your team’s work, sending essential account/invite messages, preventing abuse,
          and fixing bugs. We may email you about material changes to the service or this notice;
          we do not run marketing blasts from workspace data.
        </p>

        <h2>5. Sharing</h2>
        <p>
          Data is shared only with: (a) members and viewer guests of your own workspace, as your
          admins invite them; (b) the hosting/auth providers above, to run the service; and (c)
          authorities where we are legally required to disclose. Workspace owners/admins control
          who is invited — review Admin before client reviews.
        </p>

        <h2>6. Retention, export and deletion</h2>
        <ul>
          <li>Workspace content is kept while the workspace is active, so your history and reports remain available.</li>
          <li>Workspace owners/admins can export JSON/CSV in Settings. For account deletion or data not covered by export, email <a href="mailto:balajinia@gmail.com">balajinia@gmail.com</a> from the account email. We will confirm identity, scope and format before acting, and aim to respond within a reasonable time — there is no paid SLA today.</li>
          <li>Deleting a workspace or account removes its content from the live service; residual copies in provider logs/backups, if any, age out on the providers’ cycles. We cannot delete data your own team exported or copied elsewhere.</li>
          <li>Browser-local demo/preference data is yours to clear anytime via your browser’s site-data settings.</li>
        </ul>

        <h2>7. Security — honestly</h2>
        <p>
          Roles are enforced on the server, invite links expire after 7 days, and traffic runs over
          HTTPS. At the same time, Apex is a small, free-tier product without a dedicated security
          team, paid audits or compliance certifications (no SOC 2 / ISO claim is made). Use a
          strong unique password, invite the minimum people needed, and do not store secrets,
          passwords or regulated personal data in issues or Pages.
        </p>

        <h2>8. Children</h2>
        <p>
          Apex is a workplace tool for adults. It is not directed at children, and accounts should
          not be created for anyone below the age at which they can consent under applicable law.
        </p>

        <h2>9. Your choices &amp; contact</h2>
        <p>
          You can ask what account data we hold about you, correct it, export your workspace (see
          above), or ask for deletion. For workspace content, your workspace owner/admin is usually
          the fastest route. For everything else, contact{" "}
          <a href="mailto:balajinia@gmail.com">balajinia@gmail.com</a>. We may update this draft as
          the product and its legal review mature; material changes will be noted here with a new
          date.
        </p>
      </article>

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
