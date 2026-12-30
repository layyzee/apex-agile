// Demo seed data for the labelled Demo workspace (and landing preview).
// Synced workspaces never use this; they load from /api/ws/*.
export const STATUSES = [
  { id: "todo", label: "To do" },
  { id: "inprogress", label: "In progress" },
  { id: "inreview", label: "In review" },
  { id: "done", label: "Done" }
];
export const statusLabel = (s) => STATUSES.find((x) => x.id === s)?.label ?? String(s||"").replace(/_/g," ").replace(/\b\w/g,(c)=>c.toUpperCase());
export const PRIORITIES = ["urgent", "high", "medium", "low"];
export const TYPES = ["story", "task", "bug", "spike"];
export const ROLES = ["owner", "admin", "member", "viewer"];
let n = 0;
const iss = (key, title, status, priority, type, points, assignee, sprintId, createdDay, completedDay, desc = "") => ({
  id: `i-${key}`,
  key,
  title,
  desc,
  status,
  priority,
  type,
  points,
  assignee,
  sprintId,
  workspaceId: "ws1",
  projectId: "proj-nw", projectKey: "NW", projectName: "Northwind Product", epic: "Planning clarity", labels: ["Product","Board"], category: "Product", component: "Board",
  order: n++,
  createdDay,
  completedDay,
  comments: []
});
export function seedState() {
  n = 0;
  const issues = [
    // Sprint 12 (completed) — feeds velocity
    iss("APX-101", "Workspace switcher in the top bar", "done", "high", "story", 5, "Priya Nair", "s12", -28, -24),
    iss("APX-102", "Invite members by email with a role", "done", "high", "story", 8, "Arjun Mehta", "s12", -28, -22),
    iss("APX-103", "Board columns respect WIP limits", "done", "medium", "task", 3, "Sara Thomas", "s12", -27, -23),
    iss("APX-104", "Fix drag ghost on Safari", "done", "medium", "bug", 2, "Dev Patel", "s12", -26, -25),
    iss("APX-105", "Sprint burndown from issue history", "done", "high", "story", 5, "Priya Nair", "s12", -28, -20),
    // Sprint 13 (completed)
    iss("APX-112", "Pages: docs beside the board", "done", "high", "story", 8, "Sara Thomas", "s13", -14, -9),
    iss("APX-113", "Cmd+K search across issues and pages", "done", "high", "story", 5, "Arjun Mehta", "s13", -14, -8),
    iss("APX-114", "Viewer role is read-only everywhere", "done", "medium", "task", 3, "Dev Patel", "s13", -13, -10),
    iss("APX-115", "CSV import from Jira exports", "done", "medium", "story", 5, "Priya Nair", "s13", -14, -6),
    iss("APX-116", "Standup mode steps person by person", "done", "low", "story", 3, "Balaji Palani", "s13", -12, -7),
    // Sprint 14 (active, day 6 of 10)
    iss(
      "APX-121",
      "De-chip the board cards",
      "done",
      "high",
      "story",
      5,
      "Priya Nair",
      "s14",
      -5,
      1,
      "Cards show title, key and points only. Everything else lives in the peek panel or behind \xB7\xB7\xB7."
    ),
    iss("APX-122", "Peek panel edits without leaving the board", "done", "high", "story", 8, "Arjun Mehta", "s14", -5, 3),
    iss(
      "APX-123",
      "Keyboard model: C, /, ?, j/k",
      "inprogress",
      "high",
      "story",
      5,
      "Arjun Mehta",
      "s14",
      -5,
      null,
      "B's keyboard model inside A's quiet surface. Every shortcut listed under ?."
    ),
    iss("APX-124", "Reports drill into filtered issues", "inprogress", "medium", "story", 5, "Sara Thomas", "s14", -4, null),
    iss("APX-125", "Velocity and CFD from the same data", "inreview", "medium", "task", 3, "Dev Patel", "s14", -4, null),
    iss(
      "APX-126",
      "Admin invites enforce roles server-side",
      "inreview",
      "urgent",
      "task",
      3,
      "Priya Nair",
      "s14",
      -3,
      null,
      "The server checks the role on every action, not just the UI."
    ),
    iss("APX-127", "Backlog bulk edit for planning", "todo", "medium", "story", 5, "Sara Thomas", "s14", -5, null),
    iss("APX-128", "Mobile board stacks, never scrolls sideways", "todo", "high", "bug", 3, "Dev Patel", "s14", -2, null),
    iss("APX-129", "Sprint goal on the dashboard", "todo", "low", "task", 2, "Balaji Palani", "s14", -5, null),
    iss("APX-130", "Notifications for mentions and moves", "inprogress", "low", "story", 3, "Balaji Palani", "s14", -1, null),
    // Backlog (no sprint)
    iss("APX-141", "Saved filters per person", "todo", "medium", "story", 5, "Priya Nair", null, -9, null),
    iss("APX-142", "Cycle time report", "todo", "medium", "spike", 3, "Dev Patel", null, -8, null),
    iss("APX-143", "Page templates for retros", "todo", "low", "story", 3, "Sara Thomas", null, -7, null),
    iss("APX-144", "Import from Trello JSON", "todo", "low", "task", 5, "Arjun Mehta", null, -6, null),
    iss("APX-145", "Guest viewers for stakeholders", "todo", "high", "story", 8, "Balaji Palani", null, -5, null),
    iss("APX-146", "Audit log for admin actions", "todo", "medium", "task", 5, "Priya Nair", null, -4, null),
    // Sprint 15 (planned)
    iss("APX-151", "Release notes page from done issues", "todo", "medium", "story", 3, "Sara Thomas", "s15", -3, null),
    iss("APX-152", "Onboarding checklist for new workspaces", "todo", "high", "story", 5, "Balaji Palani", "s15", -3, null)
  ];
  const side = [
    { ...iss("SIDE-1", "Pick the next side-project idea", "inprogress", "medium", "task", 2, "Balaji Palani", null, -2, null), workspaceId: "ws2" },
    { ...iss("SIDE-2", "Write the landing copy first", "todo", "high", "story", 3, "Balaji Palani", null, -1, null), workspaceId: "ws2" },
    { ...iss("SIDE-3", "Ship something small this week", "todo", "low", "task", 1, "Balaji Palani", null, 0, null), workspaceId: "ws2" }
  ];
  return {
    version: 1,
    user: null,
    role: "owner",
    workspaceId: "ws1",
    workspaces: [
      { id: "ws1", name: "Northwind Product", keyPrefix: "APX" },
      { id: "ws2", name: "Side Projects", keyPrefix: "SIDE" }
    ],
    issues: [...issues, ...side],
    projects: [{id:"proj-nw",workspaceId:"ws1",key:"NW",name:"Northwind Product"}],
    sprints: [
      { id: "s12", name: "Sprint 12", goal: "Workspaces and invites", workspaceId: "ws1", projectId: "proj-nw", projectKey: "NW", state: "completed", startLabel: "24 Nov", endLabel: "5 Dec" },
      { id: "s13", name: "Sprint 13", goal: "Pages and search", workspaceId: "ws1", projectId: "proj-nw", projectKey: "NW", state: "completed", startLabel: "8 Dec", endLabel: "19 Dec" },
      { id: "s14", name: "Sprint 14", goal: "Quiet board, full keyboard model", workspaceId: "ws1", projectId: "proj-nw", projectKey: "NW", state: "active", startLabel: "22 Dec", endLabel: "2 Jan" },
      { id: "s15", name: "Sprint 15", goal: "Onboarding and release notes", workspaceId: "ws1", projectId: "proj-nw", projectKey: "NW", state: "planned", startLabel: "5 Jan", endLabel: "16 Jan" }
    ],
    pages: [
      {
        id: "p1",
        title: "Sprint 14 planning notes",
        workspaceId: "ws1",
        author: "Balaji Palani",
        updatedLabel: "today",
        linkedIssueIds: ["i-APX-121", "i-APX-123"],
        body: "Goal: quiet board, full keyboard model.\n\nWe agreed cards carry title, key and points only. Priority and assignee move into the peek panel. If a card needs a chip to be understood, the title is wrong.\n\nRisks: drag on touch devices, role checks are server-side."
      },
      {
        id: "p2",
        title: "How we run standup",
        workspaceId: "ws1",
        author: "Sara Thomas",
        updatedLabel: "yesterday",
        linkedIssueIds: ["i-APX-116"],
        body: "Fifteen minutes, board open, standup mode on.\n\nEach person: what moved, what is next, what is blocked. Blockers become issues before we leave the call, not after."
      },
      {
        id: "p3",
        title: "Retro \u2014 Sprint 13",
        workspaceId: "ws1",
        author: "Priya Nair",
        updatedLabel: "19 Dec",
        linkedIssueIds: [],
        body: "Went well: Pages shipped beside the board, search feels instant.\n\nTo improve: reports still felt like theatre. Next sprint every chart must drill into the issues behind it."
      }
    ],
    members: [
      { id: "m1", name: "Balaji Palani", email: "balaji@northwind.example", role: "owner" },
      { id: "m2", name: "Priya Nair", email: "priya@northwind.example", role: "admin" },
      { id: "m3", name: "Arjun Mehta", email: "arjun@northwind.example", role: "member" },
      { id: "m4", name: "Sara Thomas", email: "sara@northwind.example", role: "member" },
      { id: "m5", name: "Dev Patel", email: "dev@northwind.example", role: "viewer" }
    ],
    invites: [
      { id: "inv1", email: "new.joiner@northwind.example", role: "member", sentLabel: "2 days ago" }
    ],
    notices: [
      { id: "n1", text: "Priya moved APX-121 to Done", when: "1h ago", read: false },
      { id: "n2", text: "Arjun mentioned you on APX-123", when: "3h ago", read: false },
      { id: "n3", text: "Sprint 14 is on day 6 of 10", when: "today", read: true }
    ],
    activity: [
      "Priya Nair moved APX-121 to Done",
      "Arjun Mehta moved APX-122 to Done",
      "Sara Thomas created APX-127 in Sprint 14",
      "Dev Patel moved APX-125 to In review"
    ],
    wip: { todo: 8, inprogress: 4, inreview: 3, done: 99 },
    nextKey: 161,
    suite: [
      {id:"svc1",kind:"service",data:{title:"Laptop request — new joiner",requester:"People Ops",status:"open",priority:"high",sla:"8h"}},
      {id:"svc2",kind:"service",data:{title:"VPN access for contractor",requester:"IT",status:"in_progress",priority:"medium",sla:"24h"}},
      {id:"inc1",kind:"incident",data:{title:"Checkout latency spike",severity:"SEV2",status:"investigating",owner:"Priya Nair"}},
      {id:"auto1",kind:"automation",data:{name:"Urgent bugs get flagged",when:"issue_created",ifField:"priority",ifValue:"critical",thenAction:"set_blocked",thenValue:"",enabled:true}},
      {id:"wf1",kind:"workflow",data:{name:"Default workflow",statuses:["To do","In progress","In review","Done"]}},
      {id:"it1",kind:"issue_type",data:{name:"Story",icon:"◆",color:"#5E6AD2"}},
      {id:"it2",kind:"issue_type",data:{name:"Bug",icon:"●",color:"#b42318"}},
      {id:"it3",kind:"issue_type",data:{name:"Task",icon:"■",color:"#067647"}}
    ]
  };
}
export const initials = (name) => name.split(" ").map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase();
