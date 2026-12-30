// Public pricing page. Self-contained: inline styles + CSS vars from
// globals.css only (no edits to App.jsx / globals.css needed).
// Honesty rule: nothing is charged today. Paid plans below are planned
// packaging with estimated prices — there is no checkout, no card
// collection and no paid signup until Razorpay/Stripe are connected.

export const metadata = {
  title: "Pricing — Apex Agile",
  description:
    "Free today. Planned India-first pricing for IT-services teams, agencies and startups: Starter ₹299, Growth ₹599, Business ₹999 per user/month (annual estimate, + GST). Client guests are free. Mock checkout in Settings → Setup lab only — Razorpay and Stripe are not really connected and nothing is charged.",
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
.pub-hero{text-align:center;padding:56px 8px 8px;max-width:760px;margin:0 auto}
.pub-eyebrow{display:inline-flex;padding:4px 12px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 35%,transparent);color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--surface-solid));font-size:12px;font-weight:650;letter-spacing:.02em}
.pub-h1{font-size:clamp(32px,5vw,52px);line-height:1.08;letter-spacing:-.03em;margin:18px 0 14px;font-weight:700}
.pub-sub{color:var(--dim);font-size:17px;line-height:1.6;margin:0}
.pub-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-top:40px;align-items:stretch}
.pub-card{border:1px solid var(--border);border-radius:20px;background:var(--surface-solid);padding:24px;display:flex;flex-direction:column;box-shadow:0 12px 32px -24px rgba(23,26,33,.35)}
.pub-card-hot{border-color:color-mix(in srgb,var(--accent) 55%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 45%,transparent),0 20px 44px -24px color-mix(in srgb,var(--accent) 65%,transparent)}
.pub-plan{font-size:14px;font-weight:700;letter-spacing:.01em}
.pub-who{color:var(--dim);font-size:13.5px;line-height:1.55;min-height:42px;margin:6px 0 0}
.pub-price{font-size:38px;font-weight:750;letter-spacing:-.03em;margin:16px 0 2px}
.pub-per{color:var(--dim);font-size:13px;line-height:1.5}
.pub-list{list-style:none;padding:0;margin:18px 0 22px;display:grid;gap:9px;font-size:14px;line-height:1.5}
.pub-list li{padding-left:22px;position:relative}
.pub-list li::before{content:"✓";position:absolute;left:0;color:var(--accent);font-weight:800}
.pub-list li.pub-no{color:var(--dim)}
.pub-list li.pub-no::before{content:"—";color:var(--dim);font-weight:400}
.pub-cta{margin-top:auto;display:inline-flex;justify-content:center;align-items:center;min-height:42px;padding:10px 18px;border-radius:999px;font-size:14px;font-weight:650;text-decoration:none;border:1px solid var(--border);color:var(--text);background:var(--surface-solid)}
.pub-cta:hover{border-color:color-mix(in srgb,var(--accent) 50%,transparent)}
.pub-cta-primary{background:var(--accent);color:var(--on-accent);border-color:transparent}
.pub-note{border:1px solid var(--border);border-radius:16px;background:var(--surface);padding:18px 20px;margin-top:20px;font-size:14.5px;line-height:1.65;color:var(--dim)}
.pub-note strong{color:var(--text)}
.pub-sec{margin-top:56px}
.pub-h2{font-size:26px;letter-spacing:-.02em;margin:0 0 8px}
.pub-sec-sub{color:var(--dim);line-height:1.65;margin:0 0 20px;max-width:760px}
.pub-table-wrap{overflow-x:auto;border:1px solid var(--border);border-radius:16px;background:var(--surface-solid)}
.pub-table{border-collapse:collapse;width:100%;min-width:680px;font-size:14px}
.pub-table th,.pub-table td{padding:12px 16px;text-align:left;border-bottom:1px solid var(--border);vertical-align:top;line-height:1.5}
.pub-table th{font-weight:700}
.pub-table tr:last-child td{border-bottom:0}
.pub-table td:first-child{color:var(--dim);font-weight:550}
.pub-faq{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.pub-faq article{border:1px solid var(--border);border-radius:16px;background:var(--surface-solid);padding:20px}
.pub-faq h3{margin:0 0 8px;font-size:16px}
.pub-faq p{margin:0;color:var(--dim);line-height:1.65;font-size:14.5px}
.pub-foot{margin-top:64px;padding-top:22px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:10px 22px;color:var(--dim);font-size:13.5px}
.pub-foot a{color:var(--dim);text-decoration:none}
.pub-foot a:hover{color:var(--accent)}
@media(max-width:980px){.pub-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:640px){.pub-grid,.pub-faq{grid-template-columns:minmax(0,1fr)}.pub-hero{padding-top:36px}.pub-who{min-height:0}}
`;

const NAV = [
  ["/pricing", "Pricing"],
  ["/docs", "Docs"],
  ["/status", "Status"],
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
];

function Shell({ current, children }) {
  return (
    <main className="pub-wrap">
      <style>{CSS}</style>
      <nav className="pub-nav" aria-label="Public pages">
        <a className="pub-brand" href="/">
          <span className="pub-dot" aria-hidden="true">A</span> Apex Agile
        </a>
        <div className="pub-links">
          {NAV.map(([href, label]) => (
            <a key={href} href={href} aria-current={href === current ? "page" : undefined}>
              {label}
            </a>
          ))}
          <a href="/">Open app</a>
        </div>
      </nav>
      {children}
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

const PLANS = [
  {
    name: "Free",
    who: "For a single Scrum team trying Apex, or a startup validating its first sprint rhythm.",
    price: "₹0",
    per: "forever, for the core workspace",
    cta: ["Start free", "/", true],
    features: [
      "1 workspace · up to 3 projects",
      "Board, backlog, sprints & Pages",
      "Burndown, velocity & flow reports",
      "Roles: owner, admin, scrum master, developer, QA, viewer",
      "Client guests (viewer) — free, always",
      "Jira CSV import",
      "Best-effort email support",
    ],
  },
  {
    name: "Starter",
    who: "For a small IT-services pod or agency team running a few client projects.",
    price: "₹299",
    per: "per user / month, annual estimate, + GST",
    cta: ["Register interest", "mailto:balajinia@gmail.com?subject=Apex%20Starter%20interest", false],
    features: [
      "Everything in Free · up to 15 paid seats",
      "Up to 10 projects",
      "Service desk & incidents for client support",
      "Automation rules (planned cap: 500 runs/month)",
      "Invite links with role, pending-member admin",
      "Email support, next business day aim",
    ],
  },
  {
    name: "Growth",
    who: "For agencies and IT-services firms juggling many clients who want status without status meetings.",
    price: "₹599",
    per: "per user / month, annual estimate, + GST",
    hot: true,
    cta: ["Register interest", "mailto:balajinia@gmail.com?subject=Apex%20Growth%20interest", true],
    features: [
      "Everything in Starter",
      "Up to 50 projects · 50 paid seats (soft limits)",
      "Portfolio view across client projects",
      "Automation rules (planned cap: 5,000 runs/month)",
      "Advanced reports & drill-downs",
      "Priority email support",
    ],
  },
  {
    name: "Business",
    who: "For larger delivery organisations that need tighter control as they scale.",
    price: "₹999",
    per: "per user / month, annual estimate, + GST",
    cta: ["Talk to us", "mailto:balajinia@gmail.com?subject=Apex%20Business%20enquiry", false],
    features: [
      "Everything in Growth · up to 200 paid seats · 200 projects",
      "Unlimited automation (fair use)",
      "Admin controls & workspace governance",
      "Onboarding help for Jira migration",
      "Audit log, workspace export & Jira CSV import",
      "Roadmap, not live yet: SSO, custom data-retention",
      "Priority support with a named contact",
    ],
  },
];

const ROWS = [
  ["Price (annual estimate)", "₹0", "₹299 / user / mo", "₹599 / user / mo", "₹999 / user / mo"],
  ["Taxes", "—", "+ GST as applicable", "+ GST as applicable", "+ GST as applicable"],
  ["Paid seats (soft limit)", "Up to 5", "Up to 15", "Up to 50", "Up to 200"],
  ["Projects (soft limit)", "Up to 3", "Up to 10", "Up to 50", "Up to 200"],
  ["Client guests (viewer role)", "Free", "Free", "Free", "Free"],
  ["Board, backlog, sprints, Pages", "✓", "✓", "✓", "✓"],
  ["Reports (burndown, velocity, CFD)", "✓", "✓", "✓ + portfolio", "✓ + portfolio"],
  ["Service desk & incidents", "Preview in demo", "✓", "✓", "✓"],
  ["Automation runs / month (planned cap)", "—", "500", "5,000", "Unlimited (fair use)"],
  ["Support", "Best-effort email", "Email", "Priority email", "Priority + named contact"],
  ["Available to buy today?", "Yes — just sign up", "Not yet", "Not yet", "Not yet"],
];

export default function PricingPage() {
  return (
    <Shell current="/pricing">
      <header className="pub-hero">
        <span className="pub-eyebrow">Free today · paid plans are planned, not live</span>
        <h1 className="pub-h1">Priced for Indian teams, not dollar budgets.</h1>
        <p className="pub-sub">
          Apex is built for IT-services teams, agencies and startups in India who run client
          sprints and are tired of paying per seat for clients who only need to <em>see</em>{" "}
          progress. Client guests are free on every plan. And to be straight with you:{" "}
          <strong>nothing is being charged today</strong> — the paid prices below are our planned
          packaging so you can budget, not a checkout.
        </p>
      </header>

      <section className="pub-grid" aria-label="Plans">
        {PLANS.map((p) => (
          <article key={p.name} className={`pub-card${p.hot ? " pub-card-hot" : ""}`}>
            <div className="pub-plan">
              {p.name}
              {p.hot ? (
                <span className="pub-eyebrow" style={{ marginLeft: 8, padding: "2px 9px" }}>
                  Most agencies
                </span>
              ) : null}
            </div>
            <p className="pub-who">{p.who}</p>
            <div className="pub-price">{p.price}</div>
            <div className="pub-per">{p.per}</div>
            <ul className="pub-list">
              {p.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <a className={`pub-cta${p.cta[2] ? " pub-cta-primary" : ""}`} href={p.cta[1]}>
              {p.cta[0]}
            </a>
          </article>
        ))}
      </section>

      <div className="pub-note" role="note">
        <strong>No checkout, no card, no paid signup — yet.</strong> Razorpay (UPI, cards,
        netbanking for India) and Stripe (international cards) are planned payment partners, but
        neither is connected today, so there is nowhere to enter payment details and no way to be
        charged. Apex currently runs on ₹0 free tiers. When paid plans launch, prices above are
        the annual-billing estimate per paid user per month, plus GST as applicable; monthly
        billing, if offered, will be confirmed before launch. Plan limits are planned packaging
        and are <strong>not enforced today</strong> — we will announce clearly before anything is
        gated or charged, and existing free workspaces will not be silently converted to paid.
      </div>

      <section className="pub-sec" aria-label="Compare plans">
        <h2 className="pub-h2">Compare, honestly</h2>
        <p className="pub-sec-sub">
          A “user” is a paid seat: someone who creates and edits work. A client guest invited as a
          viewer can follow the board, sprints and reports without a paid seat — invite the client,
          skip the status deck.
        </p>
        <div className="pub-table-wrap">
          <table className="pub-table">
            <thead>
              <tr>
                <th scope="col"> </th>
                <th scope="col">Free</th>
                <th scope="col">Starter</th>
                <th scope="col">Growth</th>
                <th scope="col">Business</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r[0]}>
                  {r.map((c, i) =>
                    i === 0 ? (
                      <td key={i}>{c}</td>
                    ) : (
                      <td key={i}>{c}</td>
                    )
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="pub-sec-sub" style={{ marginTop: 16 }}>
          Worked example, at planned prices: a 10-person agency on Growth would be 10 × ₹599 =
          ₹5,990/month + GST on annual billing — and its clients still pay ₹0 as guests. That is
          an estimate for budgeting, not a quote or an invoice.
        </p>
      </section>

      <section className="pub-sec" aria-label="Pricing questions">
        <h2 className="pub-h2">Questions</h2>
        <p className="pub-sec-sub">Short answers, no fine-print games.</p>
        <div className="pub-faq">
          <article>
            <h3>Can I pay today?</h3>
            <p>
              No. There is no checkout and no payment provider connected. Use the free workspace or
              the labelled demo; if a paid plan fits your team, email{" "}
              <a href="mailto:balajinia@gmail.com">balajinia@gmail.com</a> to register interest and
              we will tell you before launch — not after a charge.
            </p>
          </article>
          <article>
            <h3>Who counts as a paid user?</h3>
            <p>
              People who create and edit work: owners, admins, scrum masters, developers and QA.
              Viewer-role client guests are free on every plan, including Free, so clients can
              follow progress themselves.
            </p>
          </article>
          <article>
            <h3>Is GST included?</h3>
            <p>
              No — planned prices are plus GST as applicable, shown separately so finance teams see
              the real number. A GST invoice would be issued once billing is live; today there is
              nothing to invoice.
            </p>
          </article>
          <article>
            <h3>What happens to my free workspace later?</h3>
            <p>
              It stays yours. If limits are ever enforced, we will announce it in advance with time
              to export or upgrade. We would rather lose a sale than surprise-charge a team — see
              the <a href="/terms">terms draft</a> and <a href="/docs">export guidance</a>.
            </p>
          </article>
        </div>
      </section>
    </Shell>
  );
}
