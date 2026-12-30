import { sql } from "../../../../lib/neon";
import { requireUser } from "../../../../lib/auth/require";
import { DEMO_EMAIL } from "../../../../lib/auth/shared";
import { ensureSuiteTable } from "../../../../lib/suite";
export const dynamic = "force-dynamic";
// Public demo seed/reset v2: five realistic projects, isolated to the
// demo account's own workspace. Never touches another user's workspace.
const DEMO_WORKSPACE_NAME = "Apex Demo — 5 projects";
const SEED_MARKER = "demo_seeded_v2";
const PEOPLE = ["Priya Nair", "Arjun Mehta", "Sara Thomas", "Dev Patel", "Balaji Palani", "Meera Iyer"];
const PROJECTS = [
 {
  "key": "NW",
  "name": "Northwind Product",
  "category": "Product",
  "start": 12,
  "goals": [
   "Workspaces and invites",
   "Pages and search",
   "Quiet board, full keyboard model",
   "Onboarding and release notes",
   "Enterprise readiness"
  ],
  "epics": [
   "Collaboration",
   "Planning clarity",
   "Trust & admin"
  ],
  "components": [
   "Board",
   "Backlog",
   "Reports",
   "Admin"
  ],
  "titles": [
   "Workspace switcher in the top bar",
   "Invite members by email with a role",
   "Board columns respect WIP limits",
   "Fix drag ghost on Safari",
   "Sprint burndown from issue history",
   "Pages: docs beside the board",
   "Cmd+K search across issues and pages",
   "Viewer role is read-only everywhere",
   "CSV import from Jira exports",
   "Standup mode steps person by person",
   "De-chip the board cards",
   "Peek panel edits without leaving the board",
   "Keyboard model: C, /, ?, j/k",
   "Reports drill into filtered issues",
   "Velocity and CFD from the same data",
   "Admin invites enforce roles server-side",
   "Backlog bulk edit for planning",
   "Mobile board stacks, never scrolls sideways",
   "Sprint goal on the dashboard",
   "Notifications for mentions and moves",
   "Release notes page from done issues",
   "Onboarding checklist for new workspaces",
   "Saved filters per person",
   "Cycle time report",
   "Guest viewers for stakeholders",
   "Audit log for admin actions"
  ]
 },
 {
  "key": "MOB",
  "name": "Mobile App",
  "category": "Mobile",
  "start": 8,
  "goals": [
   "Stable sign-in",
   "Offline basics",
   "Faster board on phones",
   "Push and deep links",
   "Store release polish"
  ],
  "epics": [
   "Mobile foundations",
   "Engagement",
   "Release quality"
  ],
  "components": [
   "iOS",
   "Android",
   "Push",
   "Offline"
  ],
  "titles": [
   "Biometric sign-in with fallback PIN",
   "Fix token refresh loop on Android",
   "App icon and splash refresh",
   "Crash reporting with release tags",
   "Offline issue cache for board",
   "Queue edits while offline",
   "Sync conflict banner and retry",
   "Image attachment compression",
   "Board swipe between columns",
   "Pull to refresh without losing filters",
   "Push notification preferences",
   "Deep link opens issue peek",
   "Mention notifications open comments",
   "Background sync respects battery saver",
   "Fix keyboard covering comment box",
   "Tablet two-pane board layout",
   "Accessibility labels for card actions",
   "Reduce cold start below two seconds",
   "In-app release notes sheet",
   "Beta feedback shake gesture",
   "Store screenshots for phone and tablet",
   "Privacy labels audit for app stores",
   "Widget shows my open issues",
   "Watch companion for standup",
   "Offline search across cached issues",
   "Share issue to WhatsApp and mail"
  ]
 },
 {
  "key": "PLT",
  "name": "Platform & API",
  "category": "Platform",
  "start": 21,
  "goals": [
   "API foundations",
   "Reliability and limits",
   "Webhooks and integrations",
   "Performance at scale",
   "Developer experience"
  ],
  "epics": [
   "Core API",
   "Reliability",
   "Integrations"
  ],
  "components": [
   "API",
   "Auth",
   "Webhooks",
   "Database"
  ],
  "titles": [
   "Versioned REST API for issues",
   "API keys with scoped permissions",
   "Rate limit headers on every response",
   "Idempotency keys for issue create",
   "Pagination cursor for large backlogs",
   "Webhook delivery retries with backoff",
   "Webhook signing secret rotation",
   "Slack integration for sprint updates",
   "GitHub pull request linking",
   "Audit trail API for admins",
   "Database index for board queries",
   "Connection pool tuning for Neon",
   "Cache workspace membership checks",
   "Background job queue for imports",
   "Import progress events over SSE",
   "Fix N+1 query in reports endpoint",
   "Load test 500 concurrent boards",
   "Backup restore drill and runbook",
   "Feature flags for gradual rollout",
   "OpenAPI docs with examples",
   "SDK for JavaScript and Python",
   "Sandbox workspace for integrators",
   "Deprecation policy for API v1",
   "SLO dashboard for API latency",
   "Tenant isolation penetration test",
   "Data export in JSON and CSV"
  ]
 },
 {
  "key": "POR",
  "name": "Customer Portal",
  "category": "Customer experience",
  "start": 5,
  "goals": [
   "Self-service basics",
   "Billing clarity",
   "Support deflection",
   "Accessibility pass",
   "Personalisation"
  ],
  "epics": [
   "Self-service",
   "Billing",
   "Support"
  ],
  "components": [
   "Portal",
   "Billing",
   "Help centre",
   "Profile"
  ],
  "titles": [
   "Customer sign-in with magic link",
   "Profile and company details page",
   "Invoice list with PDF download",
   "Payment method update flow",
   "Usage meter with plan limits",
   "Help centre search with suggestions",
   "Ticket creation from portal",
   "Ticket status timeline for customers",
   "CSAT survey after resolution",
   "Knowledge base article feedback",
   "Fix invoice total rounding display",
   "Accessibility audit for portal forms",
   "Keyboard navigation for ticket list",
   "Email preferences centre",
   "Team member invite from portal",
   "Role permissions for billing admins",
   "Download data export for compliance",
   "Status page subscription by email",
   "Chat handoff with context summary",
   "Personalised home with open tickets",
   "Renewal reminder banners",
   "Trial extension request flow",
   "Localise portal for Hindi and Tamil",
   "Session timeout warning modal",
   "Fix Safari date picker in filters",
   "Onboarding tour for new customers"
  ]
 },
 {
  "key": "DAT",
  "name": "Data & Analytics",
  "category": "Data",
  "start": 3,
  "goals": [
   "Trusted metrics",
   "Sprint analytics",
   "Executive dashboards",
   "Forecasting",
   "Data quality"
  ],
  "epics": [
   "Metrics platform",
   "Insights",
   "Forecasting"
  ],
  "components": [
   "Pipeline",
   "Dashboards",
   "Forecast",
   "Quality"
  ],
  "titles": [
   "Define north-star metric catalogue",
   "Event schema for issue lifecycle",
   "Daily ETL from product database",
   "Data quality checks with alerts",
   "Velocity trend by team and project",
   "Burndown accuracy backtest",
   "CFD bottleneck detection",
   "Cycle time percentiles report",
   "Escaped defect rate by release",
   "Executive dashboard for delivery health",
   "Forecast sprint completion probability",
   "Monte Carlo delivery forecast",
   "Anomaly alerts for throughput drop",
   "Cohort retention for workspaces",
   "Funnel from signup to first sprint",
   "Experiment results dashboard",
   "Fix duplicate events in pipeline",
   "Backfill historical sprint snapshots",
   "Metric definitions in Pages",
   "Export charts to PNG and CSV",
   "Scheduled report email every Monday",
   "Customer health score v1",
   "Churn risk signals for admins",
   "Data lineage for key metrics",
   "Privacy review for analytics events",
   "Real-time board activity stream"
  ]
 }
];
// bucket: [sprintOffset|null, count, statuses]
const BUCKETS = [
  [0,4,["done","done","done","done"]],
  [1,4,["done","done","done","done"]],
  [2,4,["done","done","done","done"]],
  [3,7,["done","done","in_progress","in_progress","in_review","todo","todo"]],
  [4,3,["todo","todo","todo"]],
  [null,4,["todo","todo","todo","todo"]],
];
const SPRINT_WINDOWS = [[70,57],[56,43],[42,29],[7,-6],[-7,-20]];
const TYPES=["story","task","bug","story","task","story"];
const PRIORITIES=["high","medium","medium","low","high","medium","critical"];
const POINTS=[5,3,2,8,3,5,2,3];
async function ensurePagesTable() {
  await sql`create table if not exists workspace_pages (id text primary key, workspace_id text not null, title text not null, body text not null default '', linked_issue_ids jsonb not null default '[]'::jsonb, author text, created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
  await sql`alter table workspace_pages add column if not exists project_key text`;
}
async function ensureDemoWorkspace(user) {
  const mine = await sql`select w.id,w.name,w.slug,m.role from memberships m join workspaces w on w.id=m.workspace_id where m.user_id=${user.id} order by w.created_at`;
  let ws = mine.find((w)=>String(w.slug||"").startsWith("apex-demo"));
  if (!ws && mine.length) { ws=mine[0]; }
  if (!ws) {
    const wsId=crypto.randomUUID(); const slug=`apex-demo-${Math.random().toString(36).slice(2,8)}`;
    await sql`insert into workspaces (id,name,slug,created_by) values (${wsId},${DEMO_WORKSPACE_NAME},${slug},${user.id})`;
    await sql`insert into memberships (workspace_id,user_id,role) values (${wsId},${user.id},'admin')`;
    ws={id:wsId,name:DEMO_WORKSPACE_NAME,slug,role:"admin"};
  }
  await sql`update workspaces set name=${DEMO_WORKSPACE_NAME}, slug=${"apex-demo-"+String(ws.id).slice(0,8)} where id=${ws.id}`;
  if (ws.role!=="admin") await sql`update memberships set role='admin' where workspace_id=${ws.id} and user_id=${user.id}`;
  return ws;
}
async function clearDemo(ws) {
  await ensurePagesTable(); await ensureSuiteTable();
  await sql`create table if not exists epics (id uuid primary key default gen_random_uuid(), workspace_id uuid not null, project_id uuid not null, title text not null, color text, created_at timestamptz not null default now())`;
  await sql`delete from workspace_suite_items where workspace_id=${ws.id}`;
  await sql`delete from workspace_pages where workspace_id=${ws.id}`;
  await sql`delete from issues where workspace_id=${ws.id}`;
  await sql`delete from sprints where workspace_id=${ws.id}`;
  await sql`delete from epics where workspace_id=${ws.id}`;
  await sql`delete from projects where workspace_id=${ws.id}`;
  await sql`delete from audit_log where workspace_id=${ws.id} and action like 'demo_seeded%'`;
}
async function counts(ws) {
  const projects=await sql`select p.key,p.name,count(distinct i.id)::int as issues,count(distinct s.id)::int as sprints,count(distinct i.id) filter (where i.sprint_id is null)::int as backlog from projects p left join issues i on i.project_id=p.id left join sprints s on s.project_id=p.id where p.workspace_id=${ws.id} group by p.key,p.name,p.created_at order by case p.key when 'NW' then 1 when 'MOB' then 2 when 'PLT' then 3 when 'POR' then 4 when 'DAT' then 5 else 6 end`;
  const totals=await sql`select (select count(*)::int from issues where workspace_id=${ws.id}) as issues,(select count(*)::int from sprints where workspace_id=${ws.id}) as sprints,(select count(*)::int from workspace_pages where workspace_id=${ws.id}) as pages,(select count(*)::int from workspace_suite_items where workspace_id=${ws.id}) as suite`;
  return {projects, ...totals[0]};
}
async function seed(user,ws) {
  await ensurePagesTable(); await ensureSuiteTable();
  let issueTotal=0;
  await Promise.all(PROJECTS.map(async (p,pi) => {
    const projectId=crypto.randomUUID();
    await sql`insert into projects (id,workspace_id,key,name,lead_user_id) values (${projectId},${ws.id},${p.key},${p.name},${user.id})`;
    const epicIds=[];
    for (const [ei,epic] of p.epics.entries()) {
      const id=crypto.randomUUID(); epicIds.push(id);
      await sql`insert into epics (id,workspace_id,project_id,title,color) values (${id},${ws.id},${projectId},${epic},${["#5E6AD2","#067647","#b54708"][ei%3]})`;
    }
    const sprintIds=[];
    for (let si=0;si<5;si++) {
      const id=crypto.randomUUID(); sprintIds.push(id);
      const state=si<3?"completed":si===3?"active":"planned";
      const [startAgo,endAgo]=SPRINT_WINDOWS[si];
      await sql`insert into sprints (id,workspace_id,project_id,name,goal,state,starts_on,ends_on) values (${id},${ws.id},${projectId},${`Sprint ${p.start+si}`},${p.goals[si]},${state},current_date-${startAgo}::int,current_date-${endAgo}::int)`;
    }
    let idx=0; const idByTitle={};
    for (const [sprintOffset,count,statuses] of BUCKETS) {
      for (let bi=0;bi<count;bi++,idx++) {
        const title=p.titles[idx]; const status=statuses[bi];
        const key=`${p.key}-${101+idx}`;
        const assignee=PEOPLE[(idx+pi)%PEOPLE.length];
        const epic=p.epics[idx%p.epics.length]; const component=p.components[idx%p.components.length];
        const labels=[p.category,component,epic,`assignee:${assignee}`];
        const labelLiteral=`{${labels.map(x=>`"${x.replaceAll('"','')}"`) .join(",")}}`;
        const createdAgo=sprintOffset===null?20-(idx%10):Math.max(1,SPRINT_WINDOWS[sprintOffset][0]-(idx%5));
        const doneAgo=status==="done"?(sprintOffset===3?[5,3,1][bi%3]:Math.max(1,SPRINT_WINDOWS[sprintOffset][1]+(bi%4))):null;
        const desc=`Category: ${p.category} · Component: ${component} · Epic: ${epic}\\n\\nAcceptance: works for the ${p.name} team, is covered in demo reports, and can be drilled into from the board.`;
        const rows=await sql`insert into issues (workspace_id,project_id,sprint_id,epic_id,key,title,description,type,status,priority,points,blocked,labels,reporter_user_id,assignee_user_id,created_at,updated_at) values (${ws.id},${projectId},${sprintOffset===null?null:sprintIds[sprintOffset]},${epicIds[idx%p.epics.length]},${key},${title},${desc},${TYPES[idx%TYPES.length]},${status},${status==="done"&&PRIORITIES[idx%PRIORITIES.length]==="critical"?"high":PRIORITIES[idx%PRIORITIES.length]},${POINTS[idx%POINTS.length]},${sprintOffset===3&&bi===5},${labelLiteral}::text[],${user.id},${user.id},now()-(${createdAgo}::int*interval '1 day'),now()-(${doneAgo===null?Math.min(createdAgo,1):doneAgo}::int*interval '1 day')) returning id`;
        idByTitle[title]=rows[0].id; issueTotal++;
      }
    }
    const activeTitles=p.titles.slice(12,19);
    const pages=[
      [`${p.name} — Sprint ${p.start+3} plan`,`Goal: ${p.goals[3]}.\\n\\nFocus: ${activeTitles.slice(0,3).join("; ")}.\\n\\nRisks and dependencies are reviewed in standup; blocked work is visible on the board and in Triage.`,activeTitles.slice(0,3)],
      [`${p.name} — how we work`,`Categories: ${p.category}. Components: ${p.components.join(", ")}. Epics: ${p.epics.join(", ")}.\\n\\nBacklog is ordered by customer impact, then risk. Reports must drill into issues, never theatre.`,[]],
      [`${p.name} — retro Sprint ${p.start+2}`,`Went well: ${p.goals[2]} shipped with predictable velocity.\\n\\nTo improve: keep WIP low, surface blockers earlier, and protect the sprint goal from scope creep.`,p.titles.slice(8,10)],
    ];
    for (const [title,body,linkedTitles] of pages) {
      const linked=linkedTitles.map(t=>idByTitle[t]).filter(Boolean);
      await sql`insert into workspace_pages (id,workspace_id,title,body,linked_issue_ids,author,project_key) values (${crypto.randomUUID()},${ws.id},${title},${body},${JSON.stringify(linked)}::jsonb,'Demo User',${p.key})`;
    }
    const suite=[
      ["service",{title:`${p.name}: access request for new joiner`,requester:"People Ops",status:"open",priority:"high",sla:"8h",projectKey:p.key,projectName:p.name,category:"Access"}],
      ["service",{title:`${p.name}: production data correction`,requester:"Support",status:"in_progress",priority:"medium",sla:"24h",projectKey:p.key,projectName:p.name,category:"Data"}],
      ["service",{title:`${p.name}: licence renewal approval`,requester:"Finance",status:"resolved",priority:"low",sla:"72h",projectKey:p.key,projectName:p.name,category:"Billing"}],
      ["incident",{title:`${p.name} latency spike`,severity:pi%2?"SEV3":"SEV2",status:"investigating",owner:PEOPLE[pi%PEOPLE.length],projectKey:p.key,projectName:p.name}],
      ["incident",{title:`${p.name} failed deployment rollback`,severity:"SEV3",status:"resolved",owner:PEOPLE[(pi+2)%PEOPLE.length],projectKey:p.key,projectName:p.name}],
      ["automation",{name:`${p.key} urgent work gets flagged`,when:"issue_created",ifField:"priority",ifValue:"critical",thenAction:"set_blocked",thenValue:"",enabled:true,projectKey:p.key,projectName:p.name}],
      ["automation",{name:`${p.key} done work is logged`,when:"issue_transitioned",ifField:"status",ifValue:"done",thenAction:"add_comment",thenValue:"Completed — check release notes",enabled:true,projectKey:p.key,projectName:p.name}],
      ["workflow",{name:`${p.name} workflow`,statuses:pi===1?["To do","In progress","In review","In QA","Done"]:["To do","In progress","In review","Done"],projectKey:p.key,projectName:p.name}],
      ["issue_type",{name:"Spike",icon:"◆",color:"#5E6AD2",projectKey:p.key,projectName:p.name}],
      ["issue_type",{name:pi===3?"Support request":"Enhancement",icon:"●",color:"#067647",projectKey:p.key,projectName:p.name}],
      ["automation_log",{ruleName:`${p.key} done work is logged`,event:"issue_transitioned",issueKey:`${p.key}-113`,result:"comment noted: Completed — check release notes",at:new Date(Date.now()-86400000*(pi+1)).toISOString(),projectKey:p.key,projectName:p.name}],
    ];
    for (const [kind,data] of suite) await sql`insert into workspace_suite_items (id,workspace_id,kind,data,created_by) values (${crypto.randomUUID()},${ws.id},${kind},${JSON.stringify(data)}::jsonb,${user.id})`;
  }));
  await sql`insert into audit_log (workspace_id,actor_user_id,action,entity,entity_id) values (${ws.id},${user.id},${SEED_MARKER},'workspace',${ws.id})`;
  return counts(ws);
}
export async function POST(req) {
  const user=await requireUser(); if(!user) return Response.json({error:"unauthenticated"},{status:401});
  if(String(user.email||"").trim().toLowerCase()!==DEMO_EMAIL) return Response.json({error:"demo_only",detail:"Demo seeding is only available to the public demo account."},{status:403});
  const body=await req.json().catch(()=>({})); const reset=body?.reset===true;
  const ws=await ensureDemoWorkspace(user);
  const seeded=await sql`select count(*)::int as n from audit_log where workspace_id=${ws.id} and action=${SEED_MARKER}`;
  if(seeded[0].n>0&&!reset) return Response.json({ok:true,seeded:0,reason:"already_seeded",workspace_id:ws.id,role:"admin",...(await counts(ws))});
  if(reset) {
    const recent=await sql`select count(*)::int as n from audit_log where workspace_id=${ws.id} and action='demo_reset' and created_at>now()-interval '60 seconds'`;
    if(recent[0].n>0) return Response.json({error:"rate_limited",detail:"Demo was just reset. Wait a minute and try again."},{status:429});
    await sql`insert into audit_log (workspace_id,actor_user_id,action,entity,entity_id) values (${ws.id},${user.id},'demo_reset','workspace',${ws.id})`;
  }
  await clearDemo(ws);
  const result=await seed(user,ws);
  return Response.json({ok:true,seeded:result.issues,...result,workspace_id:ws.id,role:"admin",reset,upgraded:!reset},{status:201});
}
