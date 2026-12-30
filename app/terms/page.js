// Public terms page — DRAFT, labelled as such. Self-contained:
// inline styles + CSS vars from globals.css only.

export const metadata = {
  title: "Terms (draft) — Apex Agile",
  description:
    "Draft terms for the free Apex Agile workspace: your content stays yours, acceptable use, no paid plan or SLA today, and what happens if the service changes. Not legal advice.",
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

export default function TermsPage() {
  return (
    <main className="pub-wrap">
      <style>{CSS}</style>
      <nav className="pub-nav" aria-label="Public pages">
        <a className="pub-brand" href="/">
          <span className="pub-dot" aria-hidden="true">A</span> Apex Agile
        </a>
        <div className="pub-links">
          {NAV.map(([href, label]) => (
            <a key={href} href={href} aria-current={href === "/terms" ? "page" : undefined}>
              {label}
            </a>
          ))}
          <a href="/">Open app</a>
        </div>
      </nav>

      <header className="pub-hero">
        <span className="pub-eyebrow">Terms · draft</span>
        <h1 className="pub-h1">Fair terms for a free workspace.</h1>
        <p className="pub-sub">
          What you can expect from Apex today, what we expect from you, and what is explicitly not
          promised yet — in plain words.
        </p>
      </header>

      <article className="pub-doc">
        <div className="pub-draft" role="note">
          <p>
            <strong>Draft — not legal advice.</strong> These are plain-language draft terms (last
            updated 30 December 2026) for a free product still hardening. They have not been
            reviewed by a lawyer. Do not rely on them as a substitute for advice on your own client
            contracts or regulatory duties. If a signed agreement with us ever conflicts with this
            page, the signed agreement governs.
          </p>
        </div>

        <h2>1. The service today</h2>
        <p>
          Apex Agile is a sprint workspace — board, backlog, sprints, reports, Pages, service and
          incidents — provided <strong>free of charge</strong> while it hardens. It runs on ₹0
          free-tier infrastructure (Vercel, Neon Postgres, Neon Auth). There is{" "}
          <strong>no paid plan, no checkout and no payment provider connected today</strong>:
          Razorpay and Stripe are mock-only in Settings → Setup lab, and the prices on the{" "}
          <a href="/pricing">pricing page</a> are estimates for planned packaging, not an offer you
          can accept or be charged under. No free workspace will be silently converted into a paid
          one.
        </p>

        <h2>2. Your account &amp; workspace</h2>
        <ul>
          <li>You are responsible for your account credentials and for who your admins invite, with what role. Review members and pending invites in Admin regularly.</li>
          <li>Viewer guests (for example clients) get read-only access to the workspace they were invited to. Only invite people your client contract allows to see that work.</li>
          <li>The public demo account and signed-out demo are shared/sample spaces. Do not put real client data in them; demo content may be reset without notice.</li>
          <li>Tell us promptly at <a href="mailto:balajinia@gmail.com">balajinia@gmail.com</a> if you believe your account or an invite link has been misused.</li>
        </ul>

        <h2>3. Your content stays yours</h2>
        <p>
          Projects, issues, Pages and other content you create remain yours (or your
          employer’s/client’s, as your own contracts provide). You grant us only the limited
          permission needed to host, sync, display and back up that content to operate the service
          for your workspace. We do not sell it and do not use it for advertising — see the{" "}
          <a href="/privacy">privacy draft</a>.
        </p>

        <h2>4. Acceptable use</h2>
        <p>Do not use Apex to:</p>
        <ul>
          <li>break the law, infringe others’ rights, or store content you have no right to share with your workspace members;</li>
          <li>store passwords, secrets, payment-card data or regulated personal data in issues or Pages;</li>
          <li>attack, overload, scrape at abusive rates, or try to bypass role enforcement or other workspaces’ boundaries;</li>
          <li>send spam or unsolicited bulk messages through invites or any messaging feature;</li>
          <li>misrepresent the free service as carrying an SLA, certification or paid support it does not have.</li>
        </ul>
        <p>
          We may suspend or remove accounts/workspaces that abuse the service or put other users
          at risk, aiming to warn first where that is safe and practical.
        </p>

        <h2>5. Availability — no SLA today</h2>
        <p>
          The service is provided <strong>“as is” and “as available”</strong>, without warranties of
          uninterrupted or error-free operation. There is no uptime SLA, no support-response SLA
          and no service credits today; support is best-effort email. Current health information is
          on the <a href="/status">status page</a>. Keep your own copies of critical source
          material (for example Jira CSV exports) — export guidance is in the{" "}
          <a href="/docs">docs</a>. If your client contract needs guaranteed availability, backup or
          data-residency terms, do not rely on the free service for that work without talking to us
          first.
        </p>

        <h2>6. Changes to the service or these terms</h2>
        <p>
          We may improve, change or discontinue features as the product hardens. For material
          changes — including ever enforcing plan limits, introducing paid plans, or shutting the
          service down — we aim to announce in advance through the app, this page or email, with a
          reasonable window to export your data (see docs for how export works today). Continuing
          to use Apex after a change takes effect means you accept the updated draft terms.
        </p>

        <h2>7. Liability</h2>
        <p>
          To the maximum extent permitted by law, and reflecting that the service is currently
          free, we are not liable for indirect, incidental or consequential losses (including lost
          profits, lost business or lost data) arising from use of the free service, and our total
          liability is limited to the amount you paid us for the service in the relevant period —
          which today is ₹0. Nothing in this draft excludes liability that cannot be excluded under
          applicable law. This clause is part of the draft and subject to legal review before any
          paid launch.
        </p>

        <h2>8. Ending use</h2>
        <p>
          You may stop using Apex at any time and request export or deletion as described in the{" "}
          <a href="/privacy">privacy draft</a>. We may end or suspend access for breach of these
          terms or if the free service is discontinued, with the notice aim in section 6. Sections
          on content ownership, liability and governing law survive the end of use.
        </p>

        <h2>9. Governing law &amp; contact</h2>
        <p>
          This draft is written with Indian users in mind and, subject to legal review, would be
          governed by the laws of India. Questions about these terms:{" "}
          <a href="mailto:balajinia@gmail.com">balajinia@gmail.com</a>. For day-to-day help, start
          with your workspace admin, then the <a href="/docs">docs</a>.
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
