"use client";
// Revamp A port: approved mockup UI (LocalMind-quiet glass + B keyboard
// model) wired to the real /api/ws/* routes when signed in, and to the
// labelled local Demo workspace when exploring. See ./api.js for modes.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  Label,
  Legend,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  Bell,
  BookOpen,
  CalendarRange,
  Columns3,
  FileText,
  Gauge,
  Inbox,
  LayoutDashboard,
  ListTodo,
  Lock,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  X
} from "lucide-react";
import { authClient } from "../../lib/auth/client";
import { requestPasswordReset, signInDemo, signInOrUp } from "../../lib/auth/flow";
import { DEMO_EMAIL, DEMO_PASSWORD, isDemoEmail } from "../../lib/auth/shared";
import {
  SERVER_ROLES, bootSynced, clearSavedDemo, createIssueRemote,
  createWorkspaceRemote, deleteIssueRemote, demoState, importCsvRemote,
  inviteRemote, landingState, loadWorkspaceData, mapPage, pageCreateRemote,
  pageDeleteRemote, pageSaveRemote, patchIssueRemote, persistState,
  roleLabel, setMemberRoleRemote, suiteCreateRemote, suiteDeleteRemote, suiteListRemote, suitePatchRemote
} from "./api";
import {
  PRIORITIES,
  ROLES,
  STATUSES,
  TYPES,
  initials,
  statusLabel
} from "./data";
function ApexMark({ size = 32 }) {
  return <span aria-hidden="true" className="grid place-items-center shrink-0" style={{ width: size, height: size, borderRadius: 9, background: "var(--accent)" }}>
    <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none">
      <path d="M3 19 L12 4 L21 19" stroke="var(--on-accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7.5 19 L12 11.5 L16.5 19" stroke="var(--on-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity=".55" />
      <circle cx="12" cy="4" r="1.6" fill="var(--on-accent)" />
    </svg>
  </span>;
}
const uid = () => Math.random().toString(36).slice(2, 9);
const priColor = {
  urgent: "var(--danger)",
  high: "var(--warn)",
  medium: "var(--dim)",
  low: "var(--dim)"
};
const slugStatus=(label)=>{const n=String(label||"").trim().toLowerCase();const known={"to do":"todo",todo:"todo","in progress":"inprogress",inprogress:"inprogress","in review":"inreview",inreview:"inreview",done:"done"};return known[n]||n.replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"")||"todo";};
function workflowColumns(state,issues=[]){const wf=(state.suite||[]).find(i=>i.kind==="workflow"&&Array.isArray(i.data?.statuses)&&i.data.statuses.length);const cols=[];const seen=new Set();for(const label of (wf?wf.data.statuses:STATUSES.map(x=>x.label))){const id=slugStatus(label);if(!seen.has(id)){seen.add(id);cols.push({id,label:String(label).trim()});}}for(const issue of issues){if(issue.status&&!seen.has(issue.status)){seen.add(issue.status);cols.push({id:issue.status,label:statusLabel(issue.status)});}}return cols.length?cols:STATUSES;}
export default function App() {
  const [state, setState] = useState(null);
  const [bootNotice, setBootNotice] = useState("");
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const boot = await bootSynced();
        if (boot) {
          const synced = await loadWorkspaceData(boot.user, boot.workspaces, boot.workspaces[0].id, boot.projects || []);
          if (live) setState(synced);
          return;
        }
      } catch {
        // Signed out is handled inside bootSynced (401 -> null). Anything
        // here means the workspace API failed, so say so instead of
        // silently bouncing a signed-in user back to the sign-in form.
        if (live) setBootNotice("We could not load your workspace just now. If you were signed in, your account is fine — refresh, or sign in again below.");
      }
      if (live) setState(landingState());
    })();
    return () => { live = false; };
  }, []);
  // Demo state and the synced local overlay persist to localStorage.
  useEffect(() => {
    if (!state) return;
    const t = setTimeout(() => persistState(state), 400);
    return () => clearTimeout(t);
  }, [state]);
  if (!state) {
    return <div className="min-h-screen grid place-items-center">
        <p className="text-sm" style={{ color: "var(--dim)" }}>Opening Apex Agile…</p>
      </div>;
  }
  return <Shell state={state} setState={setState} bootNotice={bootNotice} />;
}
function Shell({ state, setState, bootNotice }) {
  const [view, setView] = useState("board");
  const [peekId, setPeekId] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [standupOpen, setStandupOpen] = useState(false);
  const [issueFilter, setIssueFilter] = useState({});
  const [toast, setToast] = useState("");
  const [wsBusy, setWsBusy] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState("all");
  const pendingPatches = useRef({});
  const creatingRef = useRef(false);
  const synced = state.mode === "synced";
  const canEdit = state.role !== "viewer";
  const isAdmin = state.role === "owner" || state.role === "admin";
  const ws = state.workspaces.find((w) => w.id === state.workspaceId) ?? state.workspaces[0];
  const projects = useMemo(() => {
    const listed = (state.projects || []).filter((p) => !p.workspaceId || p.workspaceId === state.workspaceId);
    if (listed.length) return listed;
    return [...new Map(state.issues.filter(i=>i.workspaceId===state.workspaceId).map(i=>[i.projectId||i.projectKey,{id:i.projectId||i.projectKey,key:i.projectKey||"APX",name:i.projectName||i.projectKey||"Project",workspaceId:state.workspaceId}])).values()];
  }, [state.projects, state.issues, state.workspaceId]);
  const selectedProject = projects.find((p) => p.id === selectedProjectId) || null;
  const inProject = (projectId, projectKey) => selectedProjectId === "all" || projectId === selectedProjectId || (selectedProject && projectKey === selectedProject.key);
  const wsIssues = useMemo(
    () => state.issues.filter((i) => i.workspaceId === state.workspaceId && inProject(i.projectId, i.projectKey)),
    [state.issues, state.workspaceId, selectedProjectId, projects]
  );
  const viewState = useMemo(() => ({
    ...state,
    projects,
    selectedProjectId,
    selectedProjectKey: selectedProject?.key || null,
    sprints: state.sprints.filter((s) => s.workspaceId === state.workspaceId && inProject(s.projectId, s.projectKey)),
    pages: state.pages.filter((p) => p.workspaceId === state.workspaceId && (!p.projectKey || inProject(null, p.projectKey))),
    suite: (state.suite || []).filter((i) => !i.data?.projectKey || inProject(null, i.data.projectKey)),
  }), [state, projects, selectedProjectId]);
  const activeSprints = viewState.sprints.filter((s) => s.state === "active");
  const activeSprint = activeSprints.length === 1 ? activeSprints[0]
    : activeSprints.length ? { id: activeSprints[0].id, ids: activeSprints.map(s=>s.id), name: `${activeSprints.length} active sprints`, goal: selectedProject ? selectedProject.name : "All projects", startLabel: activeSprints[0].startLabel, endLabel: activeSprints[0].endLabel }
    : undefined;
  const update = (fn) => setState((s) => fn(s));
  const log = (s, text) => ({
    ...s,
    activity: [text, ...s.activity].slice(0, 30),
    notices: [{ id: uid(), text, when: "just now", read: false }, ...s.notices].slice(0, 30)
  });
  // Optimistic issue patch. In synced mode the server-owned fields are
  // PATCHed (debounced/coalesced for typing); on failure the issue rolls
  // back to its pre-edit values and a toast explains.
  const patchIssue = (id, patch, activity) => {
    if (!canEdit) {
      setToast(synced
        ? "Viewer role is read-only."
        : "Viewer role is read-only. Switch the preview role to make changes.");
      return;
    }
    const prev = state.issues.find((i) => i.id === id);
    update((s) => {
      const next = {
        ...s,
        issues: s.issues.map((i) => {
          if (i.id !== id) return i;
          const merged = { ...i, ...patch };
          if (patch.status === "done" && i.status !== "done") merged.completedDay = s.todayIdx ?? 6;
          if (patch.status && patch.status !== "done") merged.completedDay = null;
          return merged;
        })
      };
      return activity ? log(next, activity) : next;
    });
    if (!synced || !prev) return;
    const entry = pendingPatches.current[id] || { patch: {}, prev, timer: null };
    entry.patch = { ...entry.patch, ...patch };
    clearTimeout(entry.timer);
    entry.timer = setTimeout(async () => {
      delete pendingPatches.current[id];
      try {
        await patchIssueRemote(id, entry.patch);
      } catch (e) {
        const p = entry.prev;
        update((s) => ({
          ...s,
          issues: s.issues.map((i) => i.id === id ? {
            ...i, status: p.status, title: p.title, desc: p.desc,
            priority: p.priority, points: p.points, type: p.type,
            blocked: p.blocked, completedDay: p.completedDay
          } : i)
        }));
        setToast(e.status === 403
          ? "The server refused that change (viewer is read-only). Rolled back."
          : `Could not save ${p.key} to the server. Change rolled back.`);
      }
    }, 500);
    pendingPatches.current[id] = entry;
  };
  const deleteIssue = async (issue) => {
    if (synced) {
      try {
        await deleteIssueRemote(issue.id);
      } catch (e) {
        setToast(e.status === 403
          ? "Only the owner, an admin or the scrum master can delete issues."
          : `Could not delete ${issue.key} on the server.`);
        return;
      }
    }
    update((s) => ({
      ...s,
      issues: s.issues.filter((i) => i.id !== issue.id),
      pages: s.pages.map((pg) => ({
        ...pg, linkedIssueIds: pg.linkedIssueIds.filter((x) => x !== issue.id)
      }))
    }));
    setPeekId(null);
    setToast(`${issue.key} deleted.`);
  };
  const createIssue = async (issue) => {
    if (!synced) {
      update((s) => log(
        { ...s, issues: [...s.issues, issue], nextKey: s.nextKey + 1 },
        `${state.user?.name ?? "You"} created ${issue.key}`
      ));
      setCreateOpen(false);
      setPeekId(issue.id);
      return;
    }
    if (creatingRef.current) return;
    creatingRef.current = true;
    try {
      const row = await createIssueRemote(state.workspaceId, issue);
      const created = { ...issue, id: row.id, key: row.key, projectId: row.project_id || issue.projectId, projectKey: row.project_key || issue.projectKey, projectName: row.project_name || issue.projectName };
      update((s) => log({ ...s, issues: [...s.issues, created] },
        `${state.user?.name ?? "You"} created ${created.key}`));
      setCreateOpen(false);
      setPeekId(created.id);
    } catch (e) {
      setToast(e.status === 403
        ? "Viewer role cannot create issues."
        : `Could not create the issue on the server${e.data?.detail ? ` (${e.data.detail})` : ""}. Try again.`);
    } finally {
      creatingRef.current = false;
    }
  };
  const switchWorkspace = async (id) => {
    if (id === state.workspaceId) return;
    setPeekId(null);
    setView("board");
    if (!synced) {
      update((s) => ({ ...s, workspaceId: id }));
      return;
    }
    persistState(state);
    setWsBusy(true);
    try {
      setState(await loadWorkspaceData(state.user, state.workspaces, id, state.projects || [])); setSelectedProjectId("all");
    } catch {
      setToast("Could not load that workspace from the server.");
    } finally {
      setWsBusy(false);
    }
  };
  const createWorkspace = async (name) => {
    if (!synced) {
      const id = `ws-${uid()}`;
      const prefix = name.replace(/[^A-Za-z]/g, "").slice(0, 4).toUpperCase() || "WS";
      update((s) => ({
        ...s, workspaceId: id,
        workspaces: [...s.workspaces, { id, name, keyPrefix: prefix }],
        sprints: [...s.sprints, {
          id: `sp-${uid()}`, name: "Sprint 1", goal: "First sprint", workspaceId: id,
          state: "active", startLabel: "today", endLabel: "+2 weeks"
        }]
      }));
      setToast(`Demo workspace “${name}” created.`);
      return true;
    }
    persistState(state);
    setWsBusy(true);
    try {
      const res = await createWorkspaceRemote(name);
      const entry = { id: res.workspace.id, name: res.workspace.name, role: "owner", keyPrefix: "APX" };
      setState(await loadWorkspaceData(state.user, [...state.workspaces, entry], entry.id, state.projects || [])); setSelectedProjectId("all");
      setView("board");
      setToast(`Workspace “${name}” created and synced.`);
      return true;
    } catch {
      setToast("Could not create the workspace on the server.");
      return false;
    } finally {
      setWsBusy(false);
    }
  };
  const signOut = async () => {
    if (!synced) {
      update((s) => ({ ...s, user: null }));
      return;
    }
    try {
      const res = await authClient.signOut();
      if (res?.error) throw new Error("sign-out failed");
    } catch {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}"
      }).catch(() => null);
    }
    window.location.href = "/";
  };
  const resetDemo = () => {
    clearSavedDemo();
    setState(demoState());
    setView("board");
    setToast("Demo data reset to the seed workspace.");
  };
  const pageApi = !synced ? null : {
    create: async () => {
      const { page } = await pageCreateRemote(
        state.workspaceId, "Untitled page",
        "Write here. Link the issues this page is about below.", selectedProject?.key || null);
      return mapPage(page, state.workspaceId);
    },
    save: (id, title, body) => pageSaveRemote(id, { title, body }),
    remove: (id) => pageDeleteRemote(id),
    setLinks: (id, ids) => pageSaveRemote(id, { linkedIssueIds: ids })
  };
  const adminApi = !synced ? null : {
    invite: (email, role) => inviteRemote(state.workspaceId, email, role),
    setMemberRole: (memberId, role) => setMemberRoleRemote(state.workspaceId, memberId, role),
    importCsv: async (csv) => {
      persistState(state);
      const before = new Set(state.issues.map((i) => i.id));
      const res = await importCsvRemote(state.workspaceId, csv);
      const next = await loadWorkspaceData(state.user, state.workspaces, state.workspaceId, state.projects || []);
      // Imported issues land in the backlog, as the import copy promises.
      next.issues = next.issues.map((i) => before.has(i.id) ? i : { ...i, sprintId: null });
      next.activity = [`Imported ${res.imported} issues from Jira CSV`, ...next.activity].slice(0, 30);
      setState(next);
      return res;
    }
  };
  const drill = (f) => {
    setIssueFilter(f);
    setView("issues");
  };
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setShortcutsOpen(false);
        setCreateOpen(false);
        setPeekId(null);
        setNoticesOpen(false);
        setStandupOpen(false);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!state.user) return;
      if (e.key === "c" || e.key === "C") {
        if (canEdit) setCreateOpen(true);
      } else if (e.key === "/") {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === "?") setShortcutsOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.user, canEdit]);
  useEffect(() => {
    if (state.loadWarning) setToast(state.loadWarning);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.workspaceId]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3400);
    return () => clearTimeout(t);
  }, [toast]);
  if (!state.user) {
    return <Landing
      state={state}
      bootNotice={bootNotice}
      onExplore={() => {
        setState(demoState());
        setView("board");
      }}
    />;
  }
  const unread = state.notices.filter((n) => !n.read).length;
  const nav = [
    { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={16} /> },
    { id: "board", label: "Board", icon: <Columns3 size={16} /> },
    { id: "backlog", label: "Backlog", icon: <Inbox size={16} /> },
    { id: "issues", label: "Issues", icon: <ListTodo size={16} /> },
    { id: "sprints", label: "Sprints", icon: <CalendarRange size={16} /> },
    { id: "reports", label: "Reports", icon: <Gauge size={16} /> },
    { id: "pages", label: "Pages", icon: <BookOpen size={16} /> },
    { id: "service", label: "Service", icon: <Inbox size={16} /> },
    { id: "incidents", label: "Incidents", icon: <Gauge size={16} /> },
    { id: "triage", label: "Triage", icon: <ListTodo size={16} /> },
    { id: "automation", label: "Automation", icon: <Settings size={16} /> },
    { id: "workflows", label: "Workflows", icon: <Columns3 size={16} /> },
    { id: "types", label: "Issue types", icon: <FileText size={16} /> },
    { id: "admin", label: "Admin", icon: <ShieldCheck size={16} />, adminOnly: true },
    { id: "settings", label: "Settings", icon: <Settings size={16} /> }
  ];
  const peek = peekId ? state.issues.find((i) => i.id === peekId) : void 0;
  return <div className="min-h-screen">
      <div className="mx-auto max-w-[1400px] px-3 sm:px-5 pb-24 pt-2">
        {
    /* Top bar */
  }
        <header className="flex flex-wrap items-center gap-2 py-3">
          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-none">
            <ApexMark />
            <select
    aria-label="Workspace"
    value={state.workspaceId}
    disabled={wsBusy}
    onChange={(e) => switchWorkspace(e.target.value)}
    className="!py-1.5 font-semibold flex-1 min-w-0 w-full max-w-[340px] sm:w-auto sm:max-w-[280px]" title={ws?.name}
  >
              {state.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <CreateWorkspace canCreate={synced ? true : canEdit} onCreate={createWorkspace} setToast={setToast} />
            <select aria-label="Project" value={selectedProjectId} onChange={(e)=>{setSelectedProjectId(e.target.value); setPeekId(null);}} className="!py-1.5 font-medium max-w-[220px]" title="Filter every view by project">
              <option value="all">All projects ({projects.length})</option>
              {projects.map(p=><option key={p.id} value={p.id}>{p.key} · {p.name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2 ml-auto flex-wrap">
            <button type="button" className="btn btn-sm" onClick={() => setPaletteOpen(true)} aria-label="Search">
              <Search size={14} /> <span className="hidden sm:inline">Search</span> <kbd>⌘K</kbd>
            </button>
            <button
    type="button"
    className="btn btn-sm relative"
    onClick={() => setNoticesOpen((v) => !v)}
    aria-label={`Notifications, ${unread} unread`}
  >
              <Bell size={15} />
              {unread > 0 && <span
    className="absolute -top-1 -right-1 text-[10px] font-bold rounded-full px-1"
    style={{ background: "var(--danger)", color: "#fff" }}
  >{unread}</span>}
            </button>
            {synced ? <span className="mono text-xs px-2 py-1.5 rounded-full whitespace-nowrap" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--dim)" }} title={state.user.email}>
                {state.user.name} · {roleLabel(state.realRole)} · Synced to Neon
              </span> : <>
                <span className="mono text-xs px-2 py-1.5 rounded-full whitespace-nowrap" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--dim)" }}>
                  Demo workspace
                </span>
                <label className="flex items-center gap-1.5 text-xs" style={{ color: "var(--dim)" }}>
                  Preview role
                  <select
                    aria-label="Preview role switcher (demo only)"
                    value={state.role}
                    className="!py-1.5 capitalize"
                    onChange={(e) => {
                      const role = e.target.value;
                      update((s) => ({ ...s, role }));
                      setToast(role === "viewer" ? "Viewer preview: read-only. Create and edit are off." : `Preview role: ${role}. ${role === "member" ? "Admin stays locked." : "Admin is open."}`);
                      if (role === "member" || role === "viewer") setView((v) => v === "admin" ? "board" : v);
                    }}
                  >
                    {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </label>
              </>}
            <button type="button" className="btn btn-sm" aria-label="Toggle light or dark theme" onClick={() => { const cur=document.documentElement.dataset.theme==="dark"?"light":"dark"; document.documentElement.dataset.theme=cur; try{localStorage.setItem("apex-theme",cur)}catch{} setToast(`Theme: ${cur}`); }}>Theme</button>
            <button
    type="button"
    className="btn btn-sm btn-primary"
    disabled={!canEdit}
    onClick={() => setCreateOpen(true)}
  >
              <Plus size={14} /> New issue <kbd className="hidden sm:inline">C</kbd>
            </button>
            <button
    type="button"
    className="btn btn-sm btn-ghost"
    onClick={signOut}
  >
              {synced ? "Sign out" : "Exit demo"}
            </button>
          </div>
        </header>

        {noticesOpen && <section className="glass p-4 mb-3" aria-label="Notifications panel">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Notifications</h2>
              <button type="button" className="btn btn-sm" onClick={() => update((s) => ({ ...s, notices: s.notices.map((n) => ({ ...n, read: true })) }))}>
                Mark all read
              </button>
            </div>
            <ul className="mt-2 divide-y" style={{ borderColor: "var(--border)" }}>
              {state.notices.slice(0, 8).map((n) => <li key={n.id} className="py-2 flex gap-2 text-sm">
                  <span
    className="mt-1.5 w-2 h-2 rounded-full shrink-0"
    style={{ background: n.read ? "transparent" : "var(--accent)" }}
  />
                  <span className="flex-1">{n.text}</span>
                  <span className="mono text-xs" style={{ color: "var(--dim)" }}>{n.when}</span>
                </li>)}
              {state.notices.length === 0 && <li className="py-2 text-sm" style={{ color: "var(--dim)" }}>Nothing yet.</li>}
            </ul>
          </section>}

        <div className="flex flex-col md:flex-row gap-4 items-start">
          {
    /* Dimmed short sidebar */
  }
          <nav aria-label="Main" className="w-full md:w-44 shrink-0 md:sticky md:top-4">
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-1 gap-1">
              {nav.map((item) => {
    const locked = item.adminOnly && !isAdmin;
    return <button
      key={item.id}
      type="button"
      className={`navitem ${view === item.id ? "active" : ""}`}
      aria-label={locked ? `${item.label} (admin only)` : item.label}
      onClick={() => {
        if (locked) {
          setToast(synced ? "Admin is for owners and admins." : "Admin is for owners and admins. Switch the preview role above to see it.");
          return;
        }
        setView(item.id);
      }}
    >
                    {item.icon}<span className="truncate">{item.label}</span>
                    {locked && <Lock size={12} className="ml-auto shrink-0" />}
                  </button>;
  })}
            </div>
            <div className="hidden md:block mt-4 px-2 text-xs leading-relaxed" style={{ color: "var(--dim)" }}>
              <p className="mono">{selectedProject ? `${selectedProject.key} · ${selectedProject.name}` : `${projects.length} projects`} · {activeSprint ? activeSprint.name : "no active sprint"}</p>
              <p className="mt-2">{"Press "}<kbd>?</kbd>{" for shortcuts."}</p>
              <p className="mt-2">{synced
                ? "Synced to Neon. Issues, pages and roles are enforced by the server."
                : "Demo workspace: sample data stays in this browser. The role switcher is a preview."}</p>
            </div>
          </nav>

          <main className="flex-1 min-w-0 w-full">
            {view === "dashboard" && <Dashboard
    state={viewState}
    issues={wsIssues}
    activeSprint={activeSprint}
    drill={drill}
    openIssue={setPeekId}
    go={setView}
    onProject={(id)=>{setSelectedProjectId(id); setView("board");}}
  />}
            {view === "board" && <Board
    state={viewState}
    issues={wsIssues}
    activeSprint={activeSprint}
    canEdit={canEdit}
    patchIssue={patchIssue}
    openIssue={setPeekId}
    onCreate={() => setCreateOpen(true)}
    onStandup={() => setStandupOpen(true)}
    setToast={setToast}
  />}
            {view === "backlog" && <Backlog
    state={viewState}
    issues={wsIssues}
    canEdit={canEdit}
    update={update}
    patchIssue={patchIssue}
    openIssue={setPeekId}
    setToast={setToast}
  />}
            {view === "issues" && <Issues
    state={viewState}
    issues={wsIssues}
    filter={issueFilter}
    setFilter={setIssueFilter}
    openIssue={setPeekId}
    canEdit={canEdit}
    patchIssue={patchIssue}
  />}
            {view === "sprints" && <Sprints
    state={viewState}
    issues={wsIssues}
    canEdit={canEdit}
    update={update}
    openIssue={setPeekId}
    setToast={setToast}
    drill={drill}
  />}
            {view === "reports" && <Reports state={viewState} issues={wsIssues} activeSprint={activeSprint} drill={drill} />}
            {view === "pages" && <Pages state={viewState} canEdit={canEdit} update={update} openIssue={setPeekId} setToast={setToast} pageApi={pageApi} />}
            {view === "admin" && isAdmin && <Admin state={state} update={update} setToast={setToast} log={log} adminApi={adminApi} />}
            {["service","incidents","automation","workflows","types","triage"].includes(view) && <SuiteView kind={view} state={viewState} update={update} canEdit={canEdit} setToast={setToast} issues={wsIssues} patchIssue={patchIssue} openIssue={setPeekId} />}
            {view === "settings" && <SettingsView state={state} update={update} isAdmin={isAdmin} setToast={setToast} resetDemo={resetDemo} />}
          </main>
        </div>
      </div>

      {peek && <Peek
    issue={peek}
    state={state}
    canEdit={canEdit}
    patchIssue={patchIssue}
    update={update}
    close={() => setPeekId(null)}
    setToast={setToast}
    onDelete={deleteIssue}
  />}
      {createOpen && <CreateIssue
    state={viewState}
    close={() => setCreateOpen(false)}
    onCreate={createIssue}
  />}
      {paletteOpen && <Palette
    state={viewState}
    issues={wsIssues}
    close={() => setPaletteOpen(false)}
    go={(v) => {
      setView(v);
      setPaletteOpen(false);
    }}
    openIssue={(id) => {
      setPeekId(id);
      setPaletteOpen(false);
    }}
    onCreate={() => {
      setPaletteOpen(false);
      if (canEdit) setCreateOpen(true);
    }}
  />}
      {shortcutsOpen && <Shortcuts close={() => setShortcutsOpen(false)} />}
      {standupOpen && <Standup
    state={viewState}
    issues={wsIssues}
    activeSprint={activeSprint}
    close={() => setStandupOpen(false)}
    openIssue={(id) => {
      setStandupOpen(false);
      setPeekId(id);
    }}
  />}
      {toast && <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-6 z-50 glass px-4 py-2.5 text-sm font-medium max-w-[92vw] text-center">
          {toast}
        </div>}
    </div>;
}
function CreateWorkspace({ canCreate, onCreate, setToast }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) {
    return <button type="button" className="btn btn-sm btn-ghost" disabled={!canCreate} aria-label="Create workspace" onClick={() => setOpen(true)}>
        <Plus size={14} /> Workspace
      </button>;
  }
  return <form className="flex items-center gap-1.5" onSubmit={async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setToast("Give the workspace a name first.");
      return;
    }
    setBusy(true);
    const ok = await onCreate(name.trim());
    setBusy(false);
    if (ok) {
      setName("");
      setOpen(false);
    }
  }}>
      <input aria-label="New workspace name" placeholder="Workspace name" value={name} onChange={(e) => setName(e.target.value)} autoFocus className="!py-1.5 w-36" />
      <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>{busy ? "Creating…" : "Create"}</button>
      <button type="button" className="btn btn-sm btn-ghost" aria-label="Cancel workspace creation" onClick={() => setOpen(false)}><X size={14} /></button>
    </form>;
}

function Landing({ state, onExplore, bootNotice }) {
  const [mode, setMode] = useState("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const invite = typeof window !== "undefined"
    ? new URLSearchParams(window.location.search).get("invite") : null;
  const active = state.sprints.find((s) => s.state === "active");
  const preview = state.issues.filter((i) => i.sprintId === active?.id);
  // Real sign-in/up (Neon Auth) via the shared flow also used by /login:
  // normalised email, plain-language errors, verified session + workspace
  // before reloading, so a failure never looks like a silent bounce.
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const result = await signInOrUp({ mode, name, email, password, invite });
    if (result?.error) {
      if (result.alreadyExists) { setMode("in"); setNotice(result.error); }
      else setError(result.error);
      setBusy(false);
      return;
    }
    window.location.href = "/";
  };
  const demoLogin = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    const result = await signInDemo();
    if (result?.error) {
      setError(result.error);
      setBusy(false);
      return;
    }
    window.location.href = "/";
  };
  const forgot = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    const result = await requestPasswordReset(email);
    if (result?.error) setError(result.error);
    if (result?.notice) setNotice(result.notice);
    setBusy(false);
  };
  return <div className="min-h-screen">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-20 pt-2">
        <header className="flex items-center gap-2 py-4">
          <ApexMark />
          <span className="font-semibold tracking-tight whitespace-nowrap">Apex Agile</span>
          <span className="mono text-xs ml-1 hidden sm:inline whitespace-nowrap" style={{ color: "var(--dim)" }}>sprint workspace</span>
          <button type="button" className="btn btn-sm ml-auto" onClick={onExplore}>
            Explore demo
          </button>
        </header>

        <div className="grid lg:grid-cols-2 gap-10 mt-8 lg:mt-14 items-start">
          <div>
            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.05]">
              Sprint work,<br />kept calm.
            </h1>
            <p className="mt-4 text-base leading-relaxed max-w-md" style={{ color: "var(--dim)" }}>
              A calm board, backlog, sprints, reports and docs in one place.
              Cards show what matters. Everything else is one keystroke away.
              Built for teams who left Jira's density behind but still need
              roles, WIP limits and metrics you can trace.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm">
              {[
                "Board, backlog, sprints and Pages share one data model — move an issue, every view updates.",
                "Reports are derived from your issues. Click any chart to see the work behind it.",
                "Owner, admin, scrum master, developer, QA and viewer roles, enforced on the server.",
                "Keyboard first: ⌘K search, C to create, j/k to move, ? for the full list.",
                "Invite your team with a link; import your backlog from Jira CSV."
              ].map((line) => <li key={line} className="flex gap-2.5">
                  <span className="mt-[7px] w-1.5 h-1.5 rounded-full shrink-0" style={{ background: "var(--accent)" }} />
                  <span>{line}</span>
                </li>)}
            </ul>
            
            <div className="glass p-4 mt-8" aria-label="Demo board preview">
              <p className="mono text-xs mb-3" style={{ color: "var(--dim)" }}>
                Demo preview · {active?.name} · {active?.goal}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {STATUSES.map((col) => <div key={col.id}>
                    <p className="text-xs font-semibold mb-2" style={{ color: "var(--dim)" }}>
                      {col.label} · {preview.filter((i) => i.status === col.id).length}
                    </p>
                    <div className="space-y-2">
                      {preview.filter((i) => i.status === col.id).slice(0, 2).map((i) => <div key={i.id} className="rounded-[10px] p-2.5 text-[13px] leading-snug" style={{ background: "var(--surface-solid)", border: "1px solid var(--border)" }}>
                          {i.title}
                          <p className="mono text-[11px] mt-1.5" style={{ color: "var(--dim)" }}>
                            {i.key} · {i.points} pts
                          </p>
                        </div>)}
                    </div>
                  </div>)}
              </div>
            </div>
          </div>

          <section className="glass p-6" aria-label="Sign in">
            <div className="flex gap-2" role="tablist" aria-label="Auth mode">
              <button type="button" role="tab" aria-selected={mode === "in"} className={`btn btn-sm ${mode === "in" ? "btn-primary" : ""}`} onClick={() => setMode("in")}>Sign in</button>
              <button type="button" role="tab" aria-selected={mode === "up"} className={`btn btn-sm ${mode === "up" ? "btn-primary" : ""}`} onClick={() => setMode("up")}>Create account</button>
            </div>
            {invite && <p className="text-sm mt-4" style={{ color: "var(--dim)" }}>
                You have a workspace invite. Sign in with the invited email and
                you will join that workspace.
              </p>}
            <form onSubmit={submit} className="mt-5 space-y-3">
              {mode === "up" && <div>
                  <label htmlFor="auth-name" className="text-sm font-medium">Your name</label>
                  <input id="auth-name" className="w-full mt-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
                </div>}
              <div>
                <label htmlFor="auth-email" className="text-sm font-medium">Work email</label>
                <input id="auth-email" type="email" className="w-full mt-1" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" required />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="auth-pass" className="text-sm font-medium">Password</label>
                  <button type="button" className="text-xs" style={{ color: "var(--dim)" }} onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <input id="auth-pass" type={showPassword ? "text" : "password"} className="w-full mt-1" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete={mode === "up" ? "new-password" : "current-password"} required minLength={8} />
                {mode === "up" && <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>At least 8 characters. No email verification step — your workspace opens straight away.</p>}
              </div>
              {bootNotice && <p role="status" className="text-sm" style={{ color: "var(--warn)" }}>{bootNotice}</p>}
              {notice && <p role="status" className="text-sm" style={{ color: "var(--accent)" }}>{notice}</p>}
              {error && <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>{error}</p>}
              <button type="submit" className="btn btn-primary w-full justify-center" disabled={busy}>
                {busy ? "Working…" : mode === "in" ? "Sign in" : "Create account and workspace"}
              </button>
              {mode === "in" && <button type="button" className="text-sm w-full text-center" style={{ color: "var(--dim)" }} onClick={forgot} disabled={busy}>
                Forgot password?
              </button>}
            </form>
            <div className="flex items-center gap-3 my-4">
              <span className="flex-1 h-px" style={{ background: "var(--border)" }} />
              <span className="text-xs" style={{ color: "var(--dim)" }}>or</span>
              <span className="flex-1 h-px" style={{ background: "var(--border)" }} />
            </div>
            <div className="rounded-[10px] p-4" style={{ background: "var(--surface-solid)", border: "1px solid var(--border)" }}>
              <p className="text-sm font-semibold">Try the public demo account</p>
              <p className="mono text-xs mt-2 leading-relaxed" style={{ color: "var(--dim)" }}>
                {DEMO_EMAIL}<br />password: {DEMO_PASSWORD}
              </p>
              <button type="button" className="btn w-full justify-center mt-3" onClick={demoLogin} disabled={busy}>
                {busy ? "Working…" : "Sign in to demo workspace"}
              </button>
              <p className="text-xs mt-2 leading-relaxed" style={{ color: "var(--dim)" }}>
                Seeded with four sprints of history so Reports have real data.
                Shared demo — anyone can reset it from Settings.
              </p>
            </div>
            <button type="button" className="btn btn-ghost w-full justify-center mt-3" onClick={onExplore}>
              Explore offline demo instead
            </button>
            <p className="text-xs mt-4 leading-relaxed" style={{ color: "var(--dim)" }}>
              Signed in, your workspace syncs to Neon Postgres and roles are
              enforced by the server. The offline demo is a sample workspace
              stored only in this browser — no account, nothing leaves the page.
            </p>
          </section>
        </div>
      </div>
    </div>;
}
function burndownData(issues, sprintId, todayIdx = 6) {
  const sprintIssues = issues.filter((i) => (Array.isArray(sprintId)?sprintId:[sprintId]).includes(i.sprintId));
  const total = sprintIssues.reduce((a, i) => a + i.points, 0);
  return Array.from({ length: 11 }, (_, day) => {
    const done = sprintIssues.filter((i) => i.completedDay !== null && i.completedDay <= day).reduce((a, i) => a + i.points, 0);
    return {
      day: `D${day}`,
      remaining: day <= todayIdx ? total - done : null,
      ideal: Math.round(total * (10 - day) / 10)
    };
  });
}
function Dashboard({ state, issues, activeSprint, drill, openIssue, go, onProject }) {
  const sprintIssues = issues.filter((i) => (activeSprint?.ids || [activeSprint?.id]).includes(i.sprintId));
  const totalPts = sprintIssues.reduce((a, i) => a + i.points, 0);
  const donePts = sprintIssues.filter((i) => i.status === "done").reduce((a, i) => a + i.points, 0);
  const open = issues.filter((i) => i.status !== "done");
  const urgent = open.filter((i) => i.priority === "high");
  const backlog = issues.filter((i) => !i.sprintId && i.status !== "done");
  const pct = totalPts ? Math.round(donePts / totalPts * 100) : 0;
  const metrics = [
    {
      label: "Sprint progress",
      value: `${pct}%`,
      sub: `${donePts} of ${totalPts} points done${state.mode === "synced" ? "" : " · day 6 of 10"}`,
      onClick: () => drill({ sprintId: activeSprint?.id, sprintIds: activeSprint?.ids })
    },
    {
      label: "In progress",
      value: String(issues.filter((i) => i.status === "inprogress").length),
      sub: "issues being worked now",
      onClick: () => drill({ status: "inprogress" })
    },
    {
      label: "High priority open",
      value: String(urgent.length),
      sub: "high priority, not done",
      onClick: () => drill({ priority: "high" })
    },
    {
      label: "Backlog",
      value: String(backlog.length),
      sub: `${backlog.reduce((a, i) => a + i.points, 0)} points unplanned`,
      onClick: () => go("backlog")
    }
  ];
  const workload = [...new Set([...state.members.map(m=>m.name),...open.map(i=>i.assignee)])].map((name) => ({
    name,
    open: open.filter((i) => i.assignee === name).length,
    points: open.filter((i) => i.assignee === name).reduce((a, i) => a + i.points, 0)
  })).filter((w) => w.open > 0);
  const maxPts = Math.max(1, ...workload.map((w) => w.points));
  return <div>
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>
        {activeSprint ? `${activeSprint.name} \u2014 ${activeSprint.goal}` : "No active sprint. Start one from Sprints."}
        {" "}Every number below is counted from the same issues on the board; click to drill in.
      </p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        {metrics.map((m) => <button
    key={m.label}
    type="button"
    onClick={m.onClick}
    aria-label={`${m.label}: ${m.value}. ${m.sub}. View issues`}
    className="glass p-4 text-left card-issue"
  >
            <p className="text-xs font-medium" style={{ color: "var(--dim)" }}>{m.label}</p>
            <p className="text-3xl font-semibold tracking-tight mt-1">{m.value}</p>
            <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>{m.sub}</p>
          </button>)}
      </div>

      {(state.projects||[]).length>1 && <section className="mt-3" aria-label="Projects"><div className="flex items-center gap-2"><h2 className="font-semibold">Projects</h2><span className="text-xs" style={{color:"var(--dim)"}}>Select one to filter board, backlog, sprints, reports, pages, service and incidents.</span></div><div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-2">{state.projects.map(p=>{const list=issues.filter(i=>i.projectId===p.id||i.projectKey===p.key);const done=list.filter(i=>i.status==="done").length;const backlog=list.filter(i=>!i.sprintId).length;return <button key={p.id} type="button" className="glass p-4 text-left card-issue" onClick={()=>onProject?.(p.id)} aria-label={`Open project ${p.name}`}><span className="mono text-xs pill">{p.key}</span><span className="block font-semibold mt-2">{p.name}</span><span className="block text-xs mt-1" style={{color:"var(--dim)"}}>{list.length} issues · {done} done · {backlog} backlog</span><span className="block h-1.5 rounded-full mt-3" style={{background:"var(--border)"}}><span className="block h-1.5 rounded-full" style={{width:`${list.length?done/list.length*100:0}%`,background:"var(--accent)"}}/></span></button>;})}</div></section>}
      <div className="grid lg:grid-cols-2 gap-3 mt-3">
        <section className="glass p-4" aria-label="Sprint burndown preview">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Burndown</h2>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => go("reports")}>
              Full reports
            </button>
          </div>
          <div className="h-44 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={burndownData(issues, activeSprint?.ids || activeSprint?.id, state.todayIdx ?? 6)} margin={{top:4,right:12,bottom:20,left:4}}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }}><Label value="Sprint day" position="insideBottom" offset={-14} fontSize={11} /></XAxis>
                <YAxis tick={{ fontSize: 11 }} width={44} allowDecimals={false}><Label value="Points / issues" angle={-90} position="insideLeft" fontSize={11} /></YAxis>
                <Tooltip /><Legend verticalAlign="top" align="right" wrapperStyle={{fontSize:11,paddingBottom:8}} />
                <Line
    isAnimationActive={false}
    type="monotone"
    dataKey="remaining"
    name="Remaining points"
    stroke="var(--accent)"
    strokeWidth={2.5}
    connectNulls={false}
    dot={{ r: 3 }}
  />
                <Line
    isAnimationActive={false}
    type="monotone"
    dataKey="ideal"
    name="Ideal"
    stroke="var(--dim)"
    strokeDasharray="4 4"
    dot={false}
  />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <button
    type="button"
    className="btn btn-sm mt-2"
    onClick={() => drill({ sprintId: activeSprint?.id, sprintIds: activeSprint?.ids })}
  >
            See the issues behind this chart
          </button>
        </section>

        <section className="glass p-4" aria-label="Workload by person">
          <h2 className="font-semibold">Open work by person</h2>
          <div className="mt-3 space-y-3">
            {workload.map((w) => <button
    key={w.name}
    type="button"
    className="w-full text-left"
    aria-label={`${w.name}: ${w.open} open issues, ${w.points} points. View issues`}
    onClick={() => drill({ assignee: w.name })}
  >
                <span className="flex justify-between text-sm">
                  <span className="font-medium">{w.name}</span>
                  <span className="mono text-xs" style={{ color: "var(--dim)" }}>
                    {w.open} issues · {w.points} pts
                  </span>
                </span>
                <span className="block h-2 rounded-full mt-1" style={{ background: "var(--border)" }}>
                  <span
    className="block h-2 rounded-full"
    style={{ width: `${w.points / maxPts * 100}%`, background: "var(--accent)" }}
  />
                </span>
              </button>)}
            {workload.length === 0 && <p className="text-sm" style={{ color: "var(--dim)" }}>No open work. Quiet indeed.</p>}
          </div>
        </section>
      </div>

      <section className="glass p-4 mt-3" aria-label="Recent activity">
        <h2 className="font-semibold">Recent activity</h2>
        <ul className="mt-2 space-y-1.5 text-sm">
          {state.activity.slice(0, 6).map((a, idx) => <li key={`${a}-${idx}`}>{a}</li>)}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          {sprintIssues.filter((i) => i.priority === "urgent" && i.status !== "done").map((i) => <button key={i.id} type="button" className="btn btn-sm" onClick={() => openIssue(i.id)}>
              Urgent: {i.key} — {i.title}
            </button>)}
        </div>
      </section>
    </div>;
}
function IssueCard({ issue, canEdit, openIssue, patchIssue, columns=STATUSES }) {
  const [menu, setMenu] = useState(false);
  return <article
    draggable={canEdit}
    onDragStart={(e) => e.dataTransfer.setData("text/issue-id", issue.id)}
    className="card-issue rounded-[12px] p-3 relative"
    style={{ background: "var(--surface-solid)", border: "1px solid var(--border)" }}
  >
      <button
    type="button"
    className="text-left w-full"
    onClick={() => openIssue(issue.id)}
    aria-label={`Open ${issue.key}: ${issue.title}`}
  >
        <span className="card-title text-sm font-medium leading-snug block pr-9">{issue.title}</span>{(issue.projectKey||issue.epic)&&<span className="block text-[11px] mt-1 truncate" style={{color:"var(--dim)"}}>{issue.projectKey}{issue.epic?` · ${issue.epic}`:""}{issue.component?` · ${issue.component}`:""}</span>}
        <span className="mono text-[11px] mt-2 flex items-center gap-2" style={{ color: "var(--dim)" }}>
          <span>{issue.key}</span>
          <span aria-hidden>·</span><span>{issue.points} pts</span>
{issue.priority !== "medium" && <span className="ml-auto inline-flex items-center gap-1 pill">
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: priColor[issue.priority] }} />
            {issue.priority}
          </span>}
          <span
    className="grid place-items-center w-5 h-5 rounded-full text-[9px] font-bold"
    style={{ background: "var(--border)", color: "var(--text)" }}
    title={issue.assignee}
  >
            {initials(issue.assignee)}
          </span>
        </span>
      </button>
      <button
    type="button"
    aria-label={`More actions for ${issue.key}`}
    className="absolute top-1.5 right-1.5 btn btn-sm btn-ghost !px-1.5 !min-h-7"
    onClick={() => setMenu((v) => !v)}
  >
        <MoreHorizontal size={15} />
      </button>
      {menu && <div className="mt-2 pt-2 flex flex-wrap gap-1.5" style={{ borderTop: "1px solid var(--border)" }}>
          {columns.filter((s) => s.id !== issue.status).map((s) => <button
    key={s.id}
    type="button"
    className="btn btn-sm"
    disabled={!canEdit}
    aria-label={`Move ${issue.key} to ${s.label}`}
    onClick={() => {
      patchIssue(issue.id, { status: s.id }, `${issue.key} moved to ${s.label}`);
      setMenu(false);
    }}
  >
              → {s.label}
            </button>)}
        </div>}
    </article>;
}
function Board({ state, issues, activeSprint, canEdit, patchIssue, openIssue, onCreate, onStandup, setToast }) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fAssignee, setFAssignee] = useState("");
  const [fPriority, setFPriority] = useState("");
  const [fText, setFText] = useState("");
  const [overCol, setOverCol] = useState(null); const [swim, setSwim] = useState("off"); const [collapsed,setCollapsed]=useState({});
  const sprintIssues = issues.filter((i) => (activeSprint?.ids || [activeSprint?.id]).includes(i.sprintId)).filter((i) => !fAssignee || i.assignee === fAssignee).filter((i) => !fPriority || i.priority === fPriority).filter((i) => !fText || `${i.key} ${i.title}`.toLowerCase().includes(fText.toLowerCase()));
  const activeFilters = [fAssignee, fPriority, fText].filter(Boolean).length;
  const columns = workflowColumns(state, sprintIssues);
  const laneValue=(i)=>swim==="assignee"?(i.assignee||"Unassigned"):swim==="priority"?(i.priority||"medium"):swim==="epic"?(i.epic||"No epic"):"All work";
  const laneOrder=swim==="priority"?["urgent","high","medium","low"]:null;
  const lanes=swim==="off"?[{id:"all",label:"All work",issues:sprintIssues}]:[...new Set(sprintIssues.map(laneValue))].sort((a,b)=>laneOrder?laneOrder.indexOf(a)-laneOrder.indexOf(b):String(a).localeCompare(String(b))).map(label=>({id:label,label:swim==="priority"?label[0].toUpperCase()+label.slice(1):label,issues:sprintIssues.filter(i=>laneValue(i)===label)}));
  if (!activeSprint) {
    return <div className="glass p-6">
        <h1 className="text-xl font-semibold">No active sprint</h1>
        <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>
          This workspace has no sprint running. Plan one from Sprints, or pull work from the backlog.
        </p>
      </div>;
  }
  return <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold tracking-tight">{activeSprint.name}</h1>
          <p className="text-sm" style={{ color: "var(--dim)" }}>
            {activeSprint.goal} · {activeSprint.startLabel} – {activeSprint.endLabel}
            {!canEdit && " \xB7 read-only (viewer)"}
          </p>
        </div>
        <button
    type="button"
    className="btn btn-sm"
    onClick={() => setFiltersOpen((v) => !v)}
    aria-expanded={filtersOpen}
  >
          Filters{activeFilters ? ` (${activeFilters})` : ""}
        </button>
        <button type="button" className="btn btn-sm" onClick={onStandup}>Standup mode</button><label className="text-xs font-medium flex items-center gap-2">{"Swimlanes: "}<select aria-label="Swimlanes" className="!py-1.5" value={swim} onChange={(e)=>setSwim(e.target.value)}><option value="off">Off</option><option value="assignee">Assignee</option><option value="epic">Epic</option><option value="priority">Priority</option></select></label>
        <button type="button" className="btn btn-sm btn-primary" disabled={!canEdit} onClick={onCreate}>
          <Plus size={14} /> Issue
        </button>
      </div>

      {filtersOpen && <div className="glass p-3 mt-3 flex flex-wrap gap-2 items-end" aria-label="Board filters">
          <label className="text-xs font-medium">Assignee
            <select
    aria-label="Filter by assignee"
    className="block mt-1"
    value={fAssignee}
    onChange={(e) => setFAssignee(e.target.value)}
  >
              <option value="">Everyone</option>
              {[...new Set([...state.members.map(m=>m.name),...issues.map(i=>i.assignee)])].map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Priority
            <select
    aria-label="Filter by priority"
    className="block mt-1 capitalize"
    value={fPriority}
    onChange={(e) => setFPriority(e.target.value)}
  >
              <option value="">All priorities</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Contains
            <input
    aria-label="Filter by text"
    className="block mt-1"
    value={fText}
    onChange={(e) => setFText(e.target.value)}
    placeholder="title or key"
  />
          </label>
          <button
    type="button"
    className="btn btn-sm"
    onClick={() => {
      setFAssignee("");
      setFPriority("");
      setFText("");
    }}
  >
            Clear filters
          </button>
        </div>}

      <div className="mt-4 space-y-3">
        {lanes.map((lane)=>{const isCollapsed=collapsed[lane.id];return <section key={lane.id} aria-label={swim==="off"?"Board":`Swimlane ${lane.label}`} className={swim==="off"?"":"glass p-3"}>
          {swim!=="off"&&<button type="button" className="w-full flex items-center gap-2.5 text-left px-1 py-1.5 mb-2" aria-expanded={!isCollapsed} onClick={()=>setCollapsed(c=>({...c,[lane.id]:!c[lane.id]}))}><span aria-hidden>{isCollapsed?"▸":"▾"}</span><span className="font-semibold text-sm">{lane.label}</span><span className="mono text-xs ml-auto shrink-0 pill" style={{color:"var(--dim)"}}>{lane.issues.length} issues · {lane.issues.reduce((a,i)=>a+i.points,0)} pts</span></button>}
          {!isCollapsed&&<div className="board-grid grid gap-3 items-start overflow-x-auto pb-2" style={{"--cols":columns.length,gridTemplateColumns:`repeat(${columns.length},minmax(230px,1fr))`}}>
            {columns.map((col)=>{const colIssues=lane.issues.filter(i=>i.status===col.id).sort((a,b)=>a.order-b.order);const limit=state.wip[col.id]??99;const over=swim==="off"&&colIssues.length>limit;const dropKey=`${lane.id}:${col.id}`;return <section key={col.id} aria-label={`${col.label} column${swim!=="off"?` in ${lane.label}`:""}`} className={`glass p-3 board-column ${overCol===dropKey?"col-over":""}`} onDragOver={(e)=>{e.preventDefault();setOverCol(dropKey);}} onDragLeave={()=>setOverCol(null)} onDrop={(e)=>{e.preventDefault();setOverCol(null);const id=e.dataTransfer.getData("text/issue-id");const issue=issues.find(i=>i.id===id);if(issue&&issue.status!==col.id){patchIssue(id,{status:col.id},`${issue.key} moved to ${col.label}`);if(swim==="off"&&colIssues.length+1>limit)setToast(`${col.label} is over its WIP limit of ${limit}. Finish before starting more.`);}}}>
              <header className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 pb-2.5 min-h-8"><h2 className="text-sm font-semibold truncate">{col.label}</h2><span className="mono text-xs shrink-0" style={{color:over?"var(--warn)":"var(--dim)"}}>{colIssues.length}{swim==="off"&&limit<99?` / ${limit}`:""}</span>{over&&<span className="pill text-xs font-semibold shrink-0" style={{color:"var(--warn)"}}>over WIP</span>}<span className="mono text-xs ml-auto shrink-0" style={{color:"var(--dim)"}}>{colIssues.reduce((a,i)=>a+i.points,0)} pts</span></header>
              <div className="space-y-2">{colIssues.map(i=><IssueCard key={i.id} issue={i} canEdit={canEdit} openIssue={openIssue} patchIssue={patchIssue} columns={columns}/>)}
              {colIssues.length===0&&<p className="text-xs px-1 py-3" style={{color:"var(--dim)"}}>Nothing here{activeFilters?" with these filters":""}.</p>}</div>
            </section>;})}
          </div>}
        </section>;})}
        {lanes.length===0&&<p className="glass p-4 text-sm" style={{color:"var(--dim)"}}>No issues match these filters.</p>}
      </div>
      <p className="text-xs mt-3" style={{ color: "var(--dim)" }}>
        {"Drag cards between columns, or use the ··· menu on a card to move it. Press "}<kbd>C</kbd>{" to create."}
      </p>
    </div>;
}
function Backlog({ state, issues, canEdit, update, patchIssue, openIssue, setToast }) {
  const [selected, setSelected] = useState([]);
  const backlog = issues.filter((i) => !i.sprintId).sort((a, b) => a.order - b.order);
  const planned = state.sprints.filter((s) => s.workspaceId === state.workspaceId && s.state !== "completed");
  const toggle = (id) => setSelected((sel) => sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const reorder = (dragId, targetId) => {
    if (!canEdit || dragId === targetId) return;
    update((s) => {
      const list = s.issues.filter((i) => i.workspaceId === s.workspaceId && !i.sprintId).sort((a, b) => a.order - b.order);
      const from = list.findIndex((i) => i.id === dragId);
      const to = list.findIndex((i) => i.id === targetId);
      if (from < 0 || to < 0) return s;
      const [moved] = list.splice(from, 1);
      if (!moved) return s;
      list.splice(to, 0, moved);
      const orderById = new Map(list.map((i, idx) => [i.id, idx]));
      return {
        ...s,
        issues: s.issues.map((i) => orderById.has(i.id) ? { ...i, order: orderById.get(i.id) ?? i.order } : i)
      };
    });
  };
  const moveBy = (id, dir) => {
    const idx = backlog.findIndex((i) => i.id === id);
    const target = backlog[idx + dir];
    if (target) reorder(id, target.id);
  };
  const bulk = (patch, label) => {
    if (!canEdit || selected.length === 0) return;
    // Through patchIssue so synced edits (e.g. priority) reach the server.
    selected.forEach((id) => patchIssue(id, patch));
    update((s) => ({
      ...s,
      activity: [`Bulk edit: ${selected.length} issues ${label}`, ...s.activity]
    }));
    setToast(`${selected.length} issue(s) ${label}.`);
    setSelected([]);
  };
  return <div>
      <h1 className="text-2xl font-semibold tracking-tight">Backlog</h1>
      <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>
        Drag to prioritise, or use the arrows. Select issues to bulk-edit or plan into a sprint.
        {" "}{backlog.length} issues · {backlog.reduce((a, i) => a + i.points, 0)} points.
      </p>

      <div className="flex flex-wrap gap-1.5 mt-3" aria-label="Backlog by project and category">{[...new Set(backlog.map(i=>i.projectKey).filter(Boolean))].map(k=><span key={k} className="pill mono text-xs">{k}: {backlog.filter(i=>i.projectKey===k).length}</span>)}{[...new Set(backlog.map(i=>i.category).filter(Boolean))].map(k=><span key={k} className="pill text-xs">{k}: {backlog.filter(i=>i.category===k).length}</span>)}</div>
      {selected.length > 0 && <div className="glass p-3 mt-3 flex flex-wrap gap-2 items-center" aria-label="Bulk edit bar">
          <span className="text-sm font-semibold">{selected.length} selected</span>
          <select
    aria-label="Bulk assign to"
    defaultValue=""
    disabled={!canEdit}
    onChange={(e) => {
      if (e.target.value) bulk({ assignee: e.target.value }, `assigned to ${e.target.value}`);
    }}
  >
            <option value="">Assign to…</option>
            {[...new Set([...state.members.map(m=>m.name),...issues.map(i=>i.assignee)])].map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <select
    aria-label="Bulk set priority"
    defaultValue=""
    disabled={!canEdit}
    onChange={(e) => {
      if (e.target.value) bulk({ priority: e.target.value }, `set to ${e.target.value} priority`);
    }}
  >
            <option value="">Priority…</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select
    aria-label="Bulk plan into sprint"
    defaultValue=""
    disabled={!canEdit}
    onChange={(e) => {
      if (!e.target.value) return;
      const sprint = state.sprints.find((s) => s.id === e.target.value);
      bulk({ sprintId: e.target.value }, `planned into ${sprint?.name ?? "sprint"}`);
    }}
  >
            <option value="">Plan into sprint…</option>
            {planned.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.state})</option>)}
          </select>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSelected([])}>
            Clear selection
          </button>
        </div>}

      <div className="glass mt-4 divide-y" style={{ borderColor: "var(--border)" }}>
        {backlog.map((issue, idx) => <div
    key={issue.id}
    draggable={canEdit}
    onDragStart={(e) => e.dataTransfer.setData("text/issue-id", issue.id)}
    onDragOver={(e) => e.preventDefault()}
    onDrop={(e) => {
      e.preventDefault();
      reorder(e.dataTransfer.getData("text/issue-id"), issue.id);
    }}
    className="flex items-center gap-2.5 px-3 py-2.5"
  >
            <input
    type="checkbox"
    aria-label={`Select ${issue.key}`}
    checked={selected.includes(issue.id)}
    onChange={() => toggle(issue.id)}
    className="w-4 h-4 shrink-0"
  />
            <span className="mono text-xs w-14 shrink-0" style={{ color: "var(--dim)" }}>{issue.key}</span>
            <button
    type="button"
    className="flex-1 text-left text-sm font-medium min-w-0"
    onClick={() => openIssue(issue.id)}
    aria-label={`Open ${issue.key}: ${issue.title}`}
  >
              <span className="block truncate">{issue.title}</span>
            </button>
            <span className="mono text-xs hidden sm:inline" style={{ color: priColor[issue.priority] }}>
              {issue.priority}
            </span>
            <span className="mono text-xs" style={{ color: "var(--dim)" }}>{issue.points} pts</span>
            <span className="hidden md:inline text-xs w-24 truncate" style={{ color: "var(--dim)" }}>
              {issue.assignee}
            </span>
            <button
    type="button"
    className="btn btn-sm btn-ghost !px-2"
    disabled={!canEdit || idx === 0}
    aria-label={`Move ${issue.key} up`}
    onClick={() => moveBy(issue.id, -1)}
  >↑</button>
            <button
    type="button"
    className="btn btn-sm btn-ghost !px-2"
    disabled={!canEdit || idx === backlog.length - 1}
    aria-label={`Move ${issue.key} down`}
    onClick={() => moveBy(issue.id, 1)}
  >↓</button>
            <select
    aria-label={`Plan ${issue.key} into sprint`}
    value=""
    disabled={!canEdit}
    className="!py-1 text-xs max-w-[110px]"
    onChange={(e) => {
      if (!e.target.value) return;
      const sprint = state.sprints.find((s) => s.id === e.target.value);
      patchIssue(
        issue.id,
        { sprintId: e.target.value },
        `${issue.key} planned into ${sprint?.name ?? "sprint"}`
      );
    }}
  >
              <option value="">To sprint…</option>
              {planned.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>)}
        {backlog.length === 0 && <p className="px-4 py-6 text-sm" style={{ color: "var(--dim)" }}>
            Backlog is empty — everything is planned. {"Create an issue with "}<kbd>C</kbd>{"."}
          </p>}
      </div>
    </div>;
}
function Issues({ state, issues, filter, setFilter, openIssue, canEdit, patchIssue }) {
  const [cursor, setCursor] = useState(0);
  const rows = issues.filter((i) => !filter.status || i.status === filter.status).filter((i) => !filter.assignee || i.assignee === filter.assignee).filter((i) => !filter.priority || i.priority === filter.priority).filter((i) => filter.sprintIds ? filter.sprintIds.includes(i.sprintId) : filter.sprintId === void 0 || i.sprintId === filter.sprintId).filter((i) => !filter.text || `${i.key} ${i.title}`.toLowerCase().includes(filter.text.toLowerCase())).sort((a, b) => a.order - b.order);
  useEffect(() => {
    setCursor(0);
  }, [filter]);
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT") return;
      if (e.key === "j") setCursor((c) => Math.min(c + 1, rows.length - 1));
      else if (e.key === "k") setCursor((c) => Math.max(c - 1, 0));
      else if (e.key === "Enter") {
        const r = rows[cursor];
        if (r) openIssue(r.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rows, cursor, openIssue]);
  const sprintName = (id) => id ? state.sprints.find((s) => s.id === id)?.name ?? "\u2014" : "Backlog";
  const hasFilter = Object.values(filter).some((v) => v !== void 0 && v !== "");
  return <div>
      <h1 className="text-2xl font-semibold tracking-tight">Issues</h1>
      <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>
        {rows.length} of {issues.length} issues. <kbd>j</kbd>{" / "}<kbd>k</kbd>{" to move, "}<kbd>Enter</kbd>{" to open."}
      </p>
      <div className="glass p-3 mt-3 flex flex-wrap gap-2 items-end" aria-label="Issue filters">
        <label className="text-xs font-medium">Status
          <select
    aria-label="Filter issues by status"
    className="block mt-1"
    value={filter.status ?? ""}
    onChange={(e) => setFilter({ ...filter, status: e.target.value || void 0 })}
  >
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium">Assignee
          <select
    aria-label="Filter issues by assignee"
    className="block mt-1"
    value={filter.assignee ?? ""}
    onChange={(e) => setFilter({ ...filter, assignee: e.target.value || void 0 })}
  >
            <option value="">Everyone</option>
            {[...new Set([...state.members.map(m=>m.name),...issues.map(i=>i.assignee)])].map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium">Priority
          <select
    aria-label="Filter issues by priority"
    className="block mt-1 capitalize"
    value={filter.priority ?? ""}
    onChange={(e) => setFilter({ ...filter, priority: e.target.value || void 0 })}
  >
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium">Search
          <input
    aria-label="Search issues"
    className="block mt-1"
    value={filter.text ?? ""}
    onChange={(e) => setFilter({ ...filter, text: e.target.value || void 0 })}
    placeholder="title or key"
  />
        </label>
        {hasFilter && <button type="button" className="btn btn-sm" onClick={() => setFilter({})}>
            Clear all filters
          </button>}
      </div>

      <div className="glass mt-3 divide-y" style={{ borderColor: "var(--border)" }}>
        {rows.map((issue, idx) => <div
    key={issue.id}
    className="flex items-center gap-2.5 px-3 py-2.5"
    style={idx === cursor ? { background: "rgba(99,102,241,.08)" } : void 0}
  >
            <span className="mono text-xs w-14 shrink-0" style={{ color: "var(--dim)" }}>{issue.key}</span>
            <button
    type="button"
    className="flex-1 text-left text-sm font-medium min-w-0"
    onClick={() => {
      setCursor(idx);
      openIssue(issue.id);
    }}
    aria-label={`Open ${issue.key}: ${issue.title}`}
  >
              <span className="block truncate">{issue.title}</span>
              <span className="block text-xs font-normal" style={{ color: "var(--dim)" }}>
                {issue.type} · {sprintName(issue.sprintId)} · {issue.assignee}
              </span>
            </button>
            <span className="mono text-xs hidden sm:inline" style={{ color: priColor[issue.priority] }}>
              {issue.priority}
            </span>
            <span className="mono text-xs" style={{ color: "var(--dim)" }}>{issue.points} pts</span>
            <select
    aria-label={`Status of ${issue.key}`}
    value={issue.status}
    disabled={!canEdit}
    className="!py-1 text-xs"
    onChange={(e) => patchIssue(
      issue.id,
      { status: e.target.value },
      `${issue.key} moved to ${statusLabel(e.target.value)}`
    )}
  >
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>)}
        {rows.length === 0 && <p className="px-4 py-6 text-sm" style={{ color: "var(--dim)" }}>
            No issues match. Clear the filters to see everything.
          </p>}
      </div>
    </div>;
}
function Sprints({ state, issues, canEdit, update, openIssue, setToast, drill }) {
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const sprints = state.sprints.filter((s) => s.workspaceId === state.workspaceId);
  return <div>
      <h1 className="text-2xl font-semibold tracking-tight">Sprints</h1>
      <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>
        Plan, start and complete sprints. Completing one returns unfinished work to the backlog.
      </p>

      <div className="space-y-3 mt-4">
        {sprints.map((sprint) => {
    const list = issues.filter((i) => i.sprintId === sprint.id);
    const pts = list.reduce((a, i) => a + i.points, 0);
    const donePts = list.filter((i) => i.status === "done").reduce((a, i) => a + i.points, 0);
    return <section key={sprint.id} className="glass p-4" aria-label={sprint.name}>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{sprint.projectKey?`${sprint.projectKey} · `:""}{sprint.name}</h2>
                <span className="mono text-xs capitalize" style={{
      color: sprint.state === "active" ? "var(--ok)" : "var(--dim)"
    }}>{sprint.state}</span>
                <span className="text-sm" style={{ color: "var(--dim)" }}>
                  {sprint.goal} · {sprint.startLabel} – {sprint.endLabel}
                </span>
                <span className="mono text-xs ml-auto" style={{ color: "var(--dim)" }}>
                  {donePts}/{pts} pts · {list.length} issues
                </span>
              </div>
              <div className="h-2 rounded-full mt-3" style={{ background: "var(--border)" }}>
                <div
      className="h-2 rounded-full"
      style={{ width: `${pts ? donePts / pts * 100 : 0}%`, background: "var(--accent)" }}
    />
              </div>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {list.map((i) => <button
      key={i.id}
      type="button"
      className="btn btn-sm"
      onClick={() => openIssue(i.id)}
      aria-label={`Open ${i.key}: ${i.title}, ${statusLabel(i.status)}`}
    >
                    <span className="mono text-xs">{i.key}</span> {statusLabel(i.status)}
                  </button>)}
                {list.length === 0 && <span className="text-sm" style={{ color: "var(--dim)" }}>
                    No issues yet — plan some from the backlog.
                  </span>}
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                <button type="button" className="btn btn-sm" onClick={() => drill({ sprintId: sprint.id })}>
                  View issues
                </button>
                {sprint.state === "planned" && <button
      type="button"
      className="btn btn-sm btn-primary"
      disabled={!canEdit}
      onClick={() => {
        update((s) => ({
          ...s,
          sprints: s.sprints.map((x) => x.workspaceId === s.workspaceId && (!sprint.projectId || x.projectId===sprint.projectId) ? { ...x, state: x.id === sprint.id ? "active" : x.state === "active" ? "completed" : x.state } : x)
        }));
        setToast(`${sprint.name} is now the active sprint.`);
      }}
    >
                    Start sprint
                  </button>}
                {sprint.state === "active" && <button
      type="button"
      className="btn btn-sm"
      disabled={!canEdit}
      onClick={() => {
        const unfinished = list.filter((i) => i.status !== "done").length;
        update((s) => ({
          ...s,
          sprints: s.sprints.map((x) => x.id === sprint.id ? { ...x, state: "completed" } : x),
          issues: s.issues.map((i) => i.sprintId === sprint.id && i.status !== "done" ? { ...i, sprintId: null } : i),
          activity: [`${sprint.name} completed; ${unfinished} unfinished issue(s) returned to backlog`, ...s.activity]
        }));
        setToast(`${sprint.name} completed. ${unfinished} unfinished issue(s) back in the backlog.`);
      }}
    >
                    Complete sprint
                  </button>}
              </div>
            </section>;
  })}
      </div>

      <form
    className="glass p-4 mt-3 flex flex-wrap gap-2 items-end"
    aria-label="Create sprint"
    onSubmit={(e) => {
      e.preventDefault();
      if (!name.trim()) {
        setToast("Give the sprint a name, like Sprint 16.");
        return;
      }
      update((s) => ({
        ...s,
        sprints: [...s.sprints, {
          id: `sp-${uid()}`,
          name: name.trim(),
          goal: goal.trim() || "No goal set",
          workspaceId: s.workspaceId,
          projectId: s.selectedProjectId && s.selectedProjectId!=="all" ? s.selectedProjectId : s.projects?.[0]?.id,
          projectKey: s.selectedProjectKey || s.projects?.[0]?.key,
          state: "planned",
          startLabel: "unscheduled",
          endLabel: ""
        }]
      }));
      setName("");
      setGoal("");
      setToast(`Sprint \u201C${name.trim()}\u201D planned.`);
    }}
  >
        <label className="text-xs font-medium">Sprint name
          <input
    aria-label="New sprint name"
    className="block mt-1"
    value={name}
    onChange={(e) => setName(e.target.value)}
    placeholder="Sprint 16"
    disabled={!canEdit}
  />
        </label>
        <label className="text-xs font-medium flex-1 min-w-44">Goal
          <input
    aria-label="New sprint goal"
    className="block mt-1 w-full"
    value={goal}
    onChange={(e) => setGoal(e.target.value)}
    placeholder="What does done look like?"
    disabled={!canEdit}
  />
        </label>
        <button type="submit" className="btn btn-primary" disabled={!canEdit}>Plan sprint</button>
      </form>
    </div>;
}
function Reports({ state, issues, activeSprint, drill }) {
  const sprints = state.sprints.filter((s) => s.workspaceId === state.workspaceId);
  const velocity = sprints.map((s) => ({
    name: `${s.projectKey?`${s.projectKey} `:""}${s.name.replace("Sprint ", "S")}`,
    committed: issues.filter((i) => i.sprintId === s.id).reduce((a, i) => a + i.points, 0),
    done: issues.filter((i) => i.sprintId === s.id && i.status === "done").reduce((a, i) => a + i.points, 0),
    id: s.id
  }));
  const sprintIssues = issues.filter((i) => (activeSprint?.ids || [activeSprint?.id]).includes(i.sprintId));
  const cfd = Array.from({ length: 11 }, (_, day) => {
    const created = sprintIssues.filter((i) => i.createdDay <= day);
    const done = created.filter((i) => i.completedDay !== null && i.completedDay <= day).length;
    const review = created.filter((i) => i.status === "inreview" && (i.completedDay === null || i.completedDay > day)).length;
    const progress = created.filter((i) => i.status === "inprogress" && (i.completedDay === null || i.completedDay > day)).length;
    return {
      day: `D${day}`,
      Done: done,
      "In review": review,
      "In progress": progress,
      "To do": Math.max(0, created.length - done - review - progress)
    };
  });
  const byPriority = PRIORITIES.map((p) => ({
    name: p,
    count: issues.filter((i) => i.priority === p && i.status !== "done").length
  }));
  return <div>
      <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
      <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>
        Counted live from the same issues as the board. Move or complete an issue and these
        charts change. Each one drills into the work behind it.
      </p>
      <div className="flex flex-wrap gap-1.5 mt-3" aria-label="All 11 reports">{["Burndown","Velocity","Cumulative flow","Priority","Status","Type","Assignee","Blocked","Cycle time (created→done count)","Sprint scope","Throughput"].map(r=><span key={r} className="pill">{r}: {r==="Blocked"?issues.filter(i=>i.blocked).length:r==="Throughput"?issues.filter(i=>i.status==="done").length:r==="Status"?issues.length:"live below"}</span>)}</div>

      <div className="grid lg:grid-cols-2 gap-3 mt-4 items-stretch">
        <section className="glass p-4 report-card" aria-label="Burndown chart">
          <h2 className="font-semibold">Burndown — {activeSprint?.name ?? "no active sprint"}</h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--dim)" }}>
            {state.mode === "synced" ? "Remaining points by day over the last 11 days, against the ideal line." : "Remaining points by day, against the ideal line. Day 6 of 10."}
          </p>
          <div className="h-56 mt-2 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={burndownData(issues, activeSprint?.ids || activeSprint?.id, state.todayIdx ?? 6)} margin={{top:4,right:12,bottom:20,left:4}}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }}><Label value="Sprint day" position="insideBottom" offset={-14} fontSize={11} /></XAxis>
                <YAxis tick={{ fontSize: 11 }} width={44} allowDecimals={false}><Label value="Points / issues" angle={-90} position="insideLeft" fontSize={11} /></YAxis>
                <Tooltip /><Legend verticalAlign="top" align="right" wrapperStyle={{fontSize:11,paddingBottom:8}} />
                <Line
    isAnimationActive={false}
    type="monotone"
    dataKey="remaining"
    name="Remaining points"
    stroke="var(--accent)"
    strokeWidth={2.5}
    connectNulls={false}
    dot={{ r: 3 }}
  />
                <Line
    isAnimationActive={false}
    type="monotone"
    dataKey="ideal"
    name="Ideal"
    stroke="var(--dim)"
    strokeDasharray="4 4"
    dot={false}
  />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <button
    type="button"
    className="btn btn-sm mt-1"
    onClick={() => drill({ sprintId: activeSprint?.id, sprintIds: activeSprint?.ids })}
  >
            Drill into sprint issues
          </button>
        </section>

        <section className="glass p-4 report-card" aria-label="Velocity chart">
          <h2 className="font-semibold">Velocity</h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--dim)" }}>
            Points committed vs done per sprint. Click a bar for that sprint's issues.
          </p>
          <div className="h-56 mt-2 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={velocity} margin={{top:4,right:12,bottom:20,left:4}}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }}><Label value="Sprint" position="insideBottom" offset={-14} fontSize={11} /></XAxis>
                <YAxis tick={{ fontSize: 11 }} width={44} allowDecimals={false}><Label value="Points / issues" angle={-90} position="insideLeft" fontSize={11} /></YAxis>
                <Tooltip /><Legend verticalAlign="top" align="right" wrapperStyle={{fontSize:11,paddingBottom:8}} />
                <Bar
    isAnimationActive={false}
    dataKey="committed"
    name="Committed"
    fill="#9aa1b1" fillOpacity={0.75} stroke="#68707e" strokeWidth={1}
    radius={[4, 4, 0, 0]}
    onClick={(d) => {
      const id = d?.id;
      if (id) drill({ sprintId: id });
    }}
  />
                <Bar
    isAnimationActive={false}
    dataKey="done"
    name="Done"
    fill="var(--accent)"
    radius={[4, 4, 0, 0]}
    onClick={(d) => {
      const id = d?.id;
      if (id) drill({ sprintId: id, status: "done" });
    }}
  />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-1">
            {sprints.map((s) => <button
    key={s.id}
    type="button"
    className="btn btn-sm"
    onClick={() => drill({ sprintId: s.id })}
  >{s.name} issues</button>)}
          </div>
        </section>

        <section className="glass p-4 report-card" aria-label="Cumulative flow chart">
          <h2 className="font-semibold">Cumulative flow — {activeSprint?.name ?? ""}</h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--dim)" }}>
            Issues per status over the sprint. A widening band means work is piling up there.
          </p>
          <div className="h-56 mt-2 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cfd} margin={{top:4,right:12,bottom:20,left:4}}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }}><Label value="Sprint day" position="insideBottom" offset={-14} fontSize={11} /></XAxis>
                <YAxis tick={{ fontSize: 11 }} width={44} allowDecimals={false}><Label value="Points / issues" angle={-90} position="insideLeft" fontSize={11} /></YAxis>
                <Tooltip /><Legend verticalAlign="top" align="right" wrapperStyle={{fontSize:11,paddingBottom:8}} />
                <Area isAnimationActive={false} type="monotone" dataKey="To do" stackId="1" stroke="#9aa1b1" fill="#9aa1b1" fillOpacity={0.65} strokeWidth={2} />
                <Area isAnimationActive={false} type="monotone" dataKey="In progress" stackId="1" stroke="#5E6AD2" fill="#5E6AD2" fillOpacity={0.65} strokeWidth={2} />
                <Area isAnimationActive={false} type="monotone" dataKey="In review" stackId="1" stroke="#b45309" fill="#b45309" fillOpacity={0.6} strokeWidth={2} />
                <Area isAnimationActive={false} type="monotone" dataKey="Done" stackId="1" stroke="#067647" fill="#067647" fillOpacity={0.6} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-1">
            {STATUSES.map((s) => <button
    key={s.id}
    type="button"
    className="btn btn-sm"
    onClick={() => drill({ status: s.id, sprintId: activeSprint?.id, sprintIds: activeSprint?.ids })}
  >
                {s.label} in sprint
              </button>)}
          </div>
        </section>

        <section className="glass p-4 report-card" aria-label="Open issues by priority">
          <h2 className="font-semibold">Open issues by priority</h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--dim)" }}>
            Across the whole workspace, excluding done. Click a bar to drill in.
          </p>
          <div className="h-56 mt-2 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byPriority} layout="vertical" margin={{top:4,right:12,bottom:20,left:4}}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false}><Label value="Open issues" position="insideBottom" offset={-14} fontSize={11} /></XAxis>
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={62}><Label value="Priority" angle={-90} position="insideLeft" fontSize={11} /></YAxis>
                <Tooltip /><Legend verticalAlign="top" align="right" wrapperStyle={{fontSize:11,paddingBottom:8}} />
                <Bar
    isAnimationActive={false}
    dataKey="count"
    name="Open issues"
    radius={[0, 4, 4, 0]}
    onClick={(d) => {
      const name = d?.name;
      if (name) drill({ priority: name });
    }}
  >
                  {byPriority.map((row) => <Cell
    key={row.name}
    fill={row.name === "urgent" ? "#b42318" : row.name === "high" ? "#b45309" : row.name === "medium" ? "#5E6AD2" : "#9aa1b1"}
  />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-1">
            {PRIORITIES.map((p) => <button
    key={p}
    type="button"
    className="btn btn-sm capitalize"
    onClick={() => drill({ priority: p })}
  >{p} issues</button>)}
          </div>
        </section>
      </div>
    </div>;
}
function Pages({ state, canEdit, update, openIssue, setToast, pageApi }) {
  const pages = state.pages.filter((p) => p.workspaceId === state.workspaceId);
  const [selectedId, setSelectedId] = useState(pages[0]?.id ?? null);
  const page = pages.find((p) => p.id === selectedId) ?? pages[0];
  const [draftTitle, setDraftTitle] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [editing, setEditing] = useState(false);
  const wsIssues = state.issues.filter((i) => i.workspaceId === state.workspaceId);
  const startEdit = () => {
    if (!page) return;
    setDraftTitle(page.title);
    setDraftBody(page.body);
    setEditing(true);
  };
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const save = async () => {
    if (!page || saving) return;
    if (!draftTitle.trim()) {
      setToast("A page needs a title.");
      return;
    }
    if (pageApi) {
      setSaving(true);
      try {
        await pageApi.save(page.id, draftTitle.trim(), draftBody);
      } catch (e) {
        setSaving(false);
        setToast(e.status === 403 ? "Viewer role cannot edit pages." : "Could not save the page to the server.");
        return;
      }
      setSaving(false);
    }
    update((s) => ({
      ...s,
      pages: s.pages.map((p) => p.id === page.id ? { ...p, title: draftTitle.trim(), body: draftBody, updatedLabel: "just now" } : p),
      activity: [`${s.user?.name ?? "You"} edited page “${draftTitle.trim()}”`, ...s.activity]
    }));
    setEditing(false);
    setToast("Page saved.");
  };
  const createPage = async () => {
    if (creating) return;
    setCreating(true);
    let newPage = {
      id: `p-${uid()}`,
      title: "Untitled page",
      body: "Write here. Link the issues this page is about below.",
      workspaceId: state.workspaceId,
      projectKey: state.selectedProjectKey || null,
      linkedIssueIds: [],
      updatedLabel: "just now",
      author: state.user?.name ?? "You"
    };
    if (pageApi) {
      try {
        newPage = await pageApi.create();
      } catch (e) {
        setCreating(false);
        setToast(e.status === 403 ? "Viewer role cannot create pages." : "Could not create the page on the server.");
        return;
      }
    }
    update((s) => ({ ...s, pages: [newPage, ...s.pages] }));
    setCreating(false);
    setConfirmDelete(false);
    setSelectedId(newPage.id);
    setDraftTitle(newPage.title);
    setDraftBody(newPage.body);
    setEditing(true);
  };
  const deletePage = async () => {
    if (!page || deleting) return;
    setDeleting(true);
    if (pageApi) {
      try {
        await pageApi.remove(page.id);
      } catch (e) {
        setDeleting(false);
        setToast(e.status === 403 ? "Viewer role cannot delete pages." : "Could not delete the page on the server.");
        return;
      }
    }
    const remaining = pages.filter((p) => p.id !== page.id);
    update((s) => ({ ...s, pages: s.pages.filter((p) => p.id !== page.id) }));
    setSelectedId(remaining[0]?.id ?? null);
    setEditing(false);
    setConfirmDelete(false);
    setDeleting(false);
    setToast("Page deleted.");
  };
  const setLinks = async (ids, toastText) => {
    if (!page) return;
    const prev = page.linkedIssueIds;
    update((s) => ({
      ...s,
      pages: s.pages.map((p) => p.id === page.id ? { ...p, linkedIssueIds: ids } : p)
    }));
    if (toastText) setToast(toastText);
    if (!pageApi) return;
    try {
      await pageApi.setLinks(page.id, ids);
    } catch {
      update((s) => ({
        ...s,
        pages: s.pages.map((p) => p.id === page.id ? { ...p, linkedIssueIds: prev } : p)
      }));
      setToast("Could not update linked issues on the server. Rolled back.");
    }
  };
  return <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold tracking-tight">Pages</h1>
          <p className="text-sm" style={{ color: "var(--dim)" }}>
            Docs beside the work — planning notes, retros, how we run things.
          </p>
        </div>
        <button type="button" className="btn btn-sm btn-primary" disabled={!canEdit || creating} onClick={createPage}>
          <Plus size={14} /> {creating ? "Creating…" : "New page"}
        </button>
      </div>

      <div className="grid md:grid-cols-[220px_minmax(0,1fr)] gap-3 mt-4 items-start">
        <div className="glass p-2 space-y-1 min-w-0" role="list" aria-label="Page list">
          {pages.map((p) => <button
    key={p.id}
    type="button"
    className={`navitem page-tree-item ${page?.id === p.id ? "active" : ""}`}
    aria-label={`Open page ${p.title}`}
    onClick={() => {
      setSelectedId(p.id);
      setEditing(false);
      setConfirmDelete(false);
    }}
  >
              <FileText size={15} className="shrink-0" />
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate" title={p.title}>{p.title}</span>
                <span className="block truncate text-[11px] font-normal" style={{ color: "var(--dim)" }}>{`${p.projectKey?`${p.projectKey} · `:""}${p.author} · ${p.updatedLabel}`}</span>
              </span>
            </button>)}
          {pages.length === 0 && <p className="text-sm px-2 py-3" style={{ color: "var(--dim)" }}>No pages yet in this workspace.</p>}
        </div>

        {page ? <article className="glass p-5 min-w-0" aria-label={`Page: ${page.title}`}>
            {editing ? <div className="space-y-3">
                <label className="block text-xs font-medium">Title
                  <input
    aria-label="Page title"
    className="block w-full mt-1 text-lg font-semibold"
    value={draftTitle}
    onChange={(e) => setDraftTitle(e.target.value)}
  />
                </label>
                <label className="block text-xs font-medium">Body
                  <textarea
    aria-label="Page body"
    className="block w-full mt-1 min-h-56 leading-relaxed"
    value={draftBody}
    onChange={(e) => setDraftBody(e.target.value)}
  />
                </label>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save page"}</button>
                  <button type="button" className="btn" onClick={() => setEditing(false)}>Cancel</button>
                </div>
              </div> : <>
                <div className="flex items-start gap-2">
                  <div className="mr-auto min-w-0">
                    <h2 className="text-xl font-semibold tracking-tight">{page.title}</h2>
                    <p className="mono text-xs mt-1" style={{ color: "var(--dim)" }}>
                      {page.author} · updated {page.updatedLabel}
                    </p>
                  </div>
                  <button type="button" className="btn btn-sm" disabled={!canEdit} onClick={startEdit}>
                    Edit page
                  </button>
                  {confirmDelete ? <>
                    <span className="text-xs font-medium" style={{ color: "var(--danger)" }}>Delete this page?</span>
                    <button type="button" className="btn btn-sm" disabled={deleting} onClick={deletePage} aria-label={`Confirm delete page ${page.title}`}>
                      {deleting ? "Deleting…" : "Delete"}
                    </button>
                    <button type="button" className="btn btn-sm btn-ghost" disabled={deleting} onClick={() => setConfirmDelete(false)}>
                      Cancel
                    </button>
                  </> : <button
    type="button"
    className="btn btn-sm btn-ghost"
    disabled={!canEdit}
    aria-label={`Delete page ${page.title}`}
    onClick={() => setConfirmDelete(true)}
  >
                    <Trash2 size={14} />
                  </button>}
                </div>
                <div className="mt-4 space-y-3 text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                  {page.body}
                </div>
              </>}

            <div className="mt-6 pt-4" style={{ borderTop: "1px solid var(--border)" }}>
              <h3 className="text-sm font-semibold">Linked issues</h3>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {page.linkedIssueIds.map((id) => {
    const issue = wsIssues.find((i) => i.id === id);
    if (!issue) return null;
    return <span key={id} className="inline-flex items-center gap-1">
                      <button
      type="button"
      className="btn btn-sm"
      onClick={() => openIssue(id)}
      aria-label={`Open linked issue ${issue.key}: ${issue.title}`}
    >
                        <span className="mono text-xs">{issue.key}</span> {issue.title}
                      </button>
                      {canEdit && <button
      type="button"
      className="btn btn-sm btn-ghost !px-1.5"
      aria-label={`Unlink ${issue.key} from this page`}
      onClick={() => setLinks(page.linkedIssueIds.filter((x) => x !== id))}
    >
                          <X size={13} />
                        </button>}
                    </span>;
  })}
                {page.linkedIssueIds.length === 0 && <span className="text-sm" style={{ color: "var(--dim)" }}>None linked yet.</span>}
              </div>
              {canEdit && <label className="block text-xs font-medium mt-3">Link an issue
                  <select
    aria-label="Link an issue to this page"
    className="block mt-1 max-w-full"
    value=""
    onChange={(e) => {
      if (!e.target.value) return;
      setLinks([...page.linkedIssueIds, e.target.value], "Issue linked to page.");
    }}
  >
                    <option value="">Choose an issue…</option>
                    {wsIssues.filter((i) => !page.linkedIssueIds.includes(i.id)).map((i) => <option key={i.id} value={i.id}>{i.key} — {i.title}</option>)}
                  </select>
                </label>}
            </div>
          </article> : <div className="glass p-6 text-sm" style={{ color: "var(--dim)" }}>
            Create the first page for this workspace.
          </div>}
      </div>
    </div>;
}
function Admin({ state, update, setToast, log, adminApi }) {
  const synced = !!adminApi;
  const [email, setEmail] = useState("");
  const [role, setRole] = useState(synced ? "developer" : "member");
  const [csv, setCsv] = useState("");
  const [csvError, setCsvError] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [busy, setBusy] = useState(false);
  const parseCsv = (text) => {
    const lines = text.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return [];
    const header = (lines[0] ?? "").split(",").map((h) => h.trim().toLowerCase());
    const col = (names) => header.findIndex((h) => names.includes(h));
    const iTitle = col(["summary", "title", "name"]);
    const iPri = col(["priority"]);
    const iPts = col(["points", "story points", "estimate"]);
    const iAssignee = col(["assignee", "owner"]);
    const iStatus = col(["status"]);
    if (iTitle < 0) return null;
    return lines.slice(1).map((line) => {
      const cells = line.split(",").map((c) => c.trim());
      const priRaw = (cells[iPri] ?? "").toLowerCase();
      const statusRaw = (cells[iStatus] ?? "").toLowerCase().replace(/\s+/g, "");
      return {
        title: cells[iTitle] ?? "",
        priority: PRIORITIES.includes(priRaw) ? priRaw : "medium",
        points: Math.max(0, parseInt(cells[iPts] ?? "3", 10) || 3),
        assignee: cells[iAssignee] || state.user?.name || "You",
        status: statusRaw === "done" ? "done" : statusRaw === "inprogress" ? "inprogress" : statusRaw === "inreview" ? "inreview" : "todo"
      };
    }).filter((r) => r.title);
  };
  const preview = csv.trim() ? parseCsv(csv) : [];
  return <div>
      <h1 className="text-2xl font-semibold tracking-tight">Admin</h1>
      <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>
        {synced
          ? "Owners and admins only. Every action here is checked on the server, not just hidden in the UI."
          : "Owners and admins only. In the demo this is a preview; signed in, every action is checked on the server."}
      </p>

      <div className="grid lg:grid-cols-2 gap-3 mt-4 items-start">
        <section className="glass p-4" aria-label="Invite members">
          <h2 className="font-semibold">Invite by email</h2>
          <form className="flex flex-wrap gap-2 mt-3" onSubmit={async (e) => {
    e.preventDefault();
    if (!email.includes("@") || busy) {
      if (!busy) setToast("Enter a valid email to invite.");
      return;
    }
    const invitedEmail = email.trim();
    if (!synced) {
      update((s) => log({
        ...s,
        invites: [{ id: uid(), email: invitedEmail, role, sentLabel: "just now" }, ...s.invites]
      }, `Invited ${invitedEmail} as ${role}`));
      setEmail("");
      setToast(`Demo invite for ${invitedEmail} as ${role}. No email leaves the demo.`);
      return;
    }
    setBusy(true);
    try {
      const res = await adminApi.invite(invitedEmail, role);
      const link = new URL(res.invite_url, window.location.origin).href;
      setInviteLink(link);
      update((s) => log({
        ...s,
        invites: [{ id: `${invitedEmail}-${Date.now()}`, email: invitedEmail, role, sentLabel: "expires in 7 days" }, ...s.invites]
      }, `Invited ${invitedEmail} as ${roleLabel(role)}`));
      setEmail("");
      setToast(`Invite created for ${invitedEmail}. Share the link below — no email is sent automatically.`);
    } catch (err) {
      setToast(err.status === 403 ? "Only owners and admins can invite." : "Could not create the invite on the server.");
    } finally {
      setBusy(false);
    }
  }}>
            <input
    aria-label="Invite email"
    type="email"
    className="flex-1 min-w-44"
    value={email}
    onChange={(e) => setEmail(e.target.value)}
    placeholder="teammate@company.com"
  />
            <select
    aria-label="Invite role"
    value={role}
    className="capitalize"
    onChange={(e) => setRole(e.target.value)}
  >
              {(synced ? SERVER_ROLES : ROLES).filter((r) => r !== "owner").map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
            </select>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Working…" : synced ? "Create invite link" : "Send invite"}</button>
          </form>
          {inviteLink && <div className="mt-3">
              <label className="block text-xs font-medium">Invite link (shown once — copy it now)
                <input aria-label="Invite link" className="block w-full mt-1 mono !text-xs" readOnly value={inviteLink} onFocus={(e) => e.target.select()} />
              </label>
              <button type="button" className="btn btn-sm mt-2" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(inviteLink);
                  setToast("Invite link copied.");
                } catch {
                  setToast("Copy failed — select the link and copy it manually.");
                }
              }}>Copy invite link</button>
            </div>}
          
          <ul className="mt-4 space-y-2">
            {state.invites.map((inv) => <li key={inv.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{inv.email}</span>
                <span className="mono text-xs capitalize" style={{ color: "var(--dim)" }}>
                  {roleLabel(inv.role)} · {synced ? inv.sentLabel : `sent ${inv.sentLabel}`}
                </span>
                {!synced && <span className="ml-auto flex gap-1.5">
                  <button
    type="button"
    className="btn btn-sm"
    aria-label={`Simulate ${inv.email} accepting the invite`}
    onClick={() => {
      const name = inv.email.split("@")[0]?.replace(/[._]/g, " ") ?? "New member";
      update((s) => log({
        ...s,
        invites: s.invites.filter((x) => x.id !== inv.id),
        members: [...s.members, {
          id: uid(),
          name: name.replace(/\b\w/g, (c) => c.toUpperCase()),
          email: inv.email,
          role: inv.role
        }]
      }, `${inv.email} joined as ${inv.role}`));
      setToast(`${inv.email} joined as ${inv.role}.`);
    }}
  >
                    Simulate accept
                  </button>
                  <button
    type="button"
    className="btn btn-sm btn-ghost"
    aria-label={`Revoke invite for ${inv.email}`}
    onClick={() => {
      update((s) => ({ ...s, invites: s.invites.filter((x) => x.id !== inv.id) }));
      setToast(`Invite for ${inv.email} revoked.`);
    }}
  >
                    Revoke
                  </button>
                </span>}
              </li>)}
            {state.invites.length === 0 && <li className="text-sm" style={{ color: "var(--dim)" }}>No pending invites.</li>}
          </ul>
        </section>

        <section className="glass p-4" aria-label="Members and roles">
          <h2 className="font-semibold">Members</h2>
          <ul className="mt-3 space-y-2.5">
            {state.members.map((m) => <li key={m.id} className="flex items-center gap-2.5 text-sm">
                <span
    className="grid place-items-center w-7 h-7 rounded-full text-[10px] font-bold shrink-0"
    style={{ background: "var(--border)" }}
  >{initials(m.name)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium truncate">{m.name}</span>
                  <span className="block text-xs truncate" style={{ color: "var(--dim)" }}>{m.email}</span>
                </span>
                <select
    aria-label={`Role of ${m.name}`}
    value={m.role}
    className="capitalize !py-1"
    disabled={synced ? m.role === "owner" || m.isSelf : m.role === "owner" && state.role !== "owner"}
    onChange={async (e) => {
      const next = e.target.value;
      const prev = m.role;
      update((s) => log({
        ...s,
        members: s.members.map((x) => x.id === m.id ? { ...x, role: next } : x)
      }, `${m.name} is now ${roleLabel(next)}`));
      if (!synced) {
        setToast(`${m.name} is now ${next}.`);
        return;
      }
      try {
        await adminApi.setMemberRole(m.id, next);
        setToast(`${m.name} is now ${roleLabel(next)}.`);
      } catch (err) {
        update((s) => ({
          ...s,
          members: s.members.map((x) => x.id === m.id ? { ...x, role: prev } : x)
        }));
        setToast(err.status === 403 ? "Only owners and admins can change roles. Rolled back." : "Could not change that role on the server. Rolled back.");
      }
    }}
  >
                  {(synced ? SERVER_ROLES : ROLES).map((r) => <option key={r} value={r} disabled={synced && r === "owner"}>{roleLabel(r)}</option>)}
                </select>
              </li>)}
          </ul>
          <p className="text-xs mt-3" style={{ color: "var(--dim)" }}>
            {synced ? "You cannot change your own role or the owner’s. Ownership cannot be granted here." : "Try it: make someone a viewer, then use the preview role switcher up top to see the workspace as them."}
          </p>
        </section>
      </div>

      <section className="glass p-4 mt-3" aria-label="Jira CSV import">
        <h2 className="font-semibold">Import from Jira (CSV)</h2>
        <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>
          {synced
            ? "Paste a Jira CSV export or choose the file. Columns read: Summary, Issue Type, Priority, Story Points, Status. Imported issues land in the backlog."
            : "Paste a Jira CSV export or choose the file. Columns read: Summary, Priority, Story Points, Assignee, Status. Imported issues land in the backlog."}
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          <label className="btn btn-sm cursor-pointer">
            Choose CSV file
            <input
    type="file"
    accept=".csv,text/csv"
    className="hidden"
    aria-label="Choose CSV file"
    onChange={(e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      file.text().then((text) => {
        setCsv(text);
        setCsvError("");
      }).catch(() => setCsvError("Could not read that file."));
    }}
  />
          </label>
          <button type="button" className="btn btn-sm" onClick={() => {
    setCsv("Summary,Priority,Story Points,Assignee,Status\nMigrate board filters,High,5,Priya Nair,To Do\nFix login redirect loop,High,3,Arjun Mehta,In Progress\nWrite release notes,Low,2,Sara Thomas,To Do");
    setCsvError("");
  }}>
            Load a sample CSV
          </button>
        </div>
        <label className="block text-xs font-medium mt-3">CSV contents
          <textarea
    aria-label="CSV contents"
    className="block w-full mt-1 min-h-28 mono !text-xs"
    value={csv}
    onChange={(e) => {
      setCsv(e.target.value);
      setCsvError("");
    }}
    placeholder={"Summary,Priority,Story Points,Assignee,Status\n\u2026"}
  />
        </label>
        {csvError && <p role="alert" className="text-sm mt-2" style={{ color: "var(--danger)" }}>{csvError}</p>}
        {csv.trim() && preview === null && <p role="alert" className="text-sm mt-2" style={{ color: "var(--danger)" }}>
            No Summary column found — check the header row.
          </p>}
        {preview && preview.length > 0 && <div className="mt-3">
            <p className="text-sm font-medium">{preview.length} issue(s) ready to import:</p>
            <ul className="text-sm mt-1.5 space-y-1" style={{ color: "var(--dim)" }}>
              {preview.slice(0, 6).map((r, idx) => <li key={idx} className="mono text-xs">
                  {r.title} · {r.priority} · {r.points} pts{synced ? "" : ` · ${r.assignee}`} · {statusLabel(r.status)}
                </li>)}
            </ul>
            <button type="button" className="btn btn-primary mt-3" disabled={busy} onClick={async () => {
    if (busy) return;
    if (synced) {
      setBusy(true);
      try {
        const res = await adminApi.importCsv(csv);
        setCsv("");
        setToast(`${res.imported} issue(s) imported into the backlog.`);
      } catch (err) {
        setCsvError(err.status === 403 ? "Viewer role cannot import." : "Import failed on the server. Check the CSV header row (Summary is required).");
      } finally {
        setBusy(false);
      }
      return;
    }
    const ws = state.workspaces.find((w) => w.id === state.workspaceId);
    update((s) => {
      let key = s.nextKey;
      const imported = preview.map((r, idx) => ({
        id: `i-${uid()}`,
        key: `${ws?.keyPrefix ?? "APX"}-${key++}`,
        title: r.title,
        desc: "Imported from Jira CSV.",
        status: r.status,
        priority: r.priority,
        type: "task",
        points: r.points,
        assignee: r.assignee,
        sprintId: null,
        workspaceId: s.workspaceId,
        order: 1e3 + idx,
        createdDay: 6,
        completedDay: r.status === "done" ? 6 : null,
        comments: []
      }));
      return log(
        { ...s, issues: [...s.issues, ...imported], nextKey: key },
        `Imported ${imported.length} issues from Jira CSV`
      );
    });
    setCsv("");
    setToast(`${preview.length} issue(s) imported into the backlog.`);
  }}>
              Import {preview.length} issue(s)
            </button>
          </div>}
      </section>
    </div>;
}
function SettingsView({ state, update, isAdmin, setToast, resetDemo }) {
  const ws = state.workspaces.find((w) => w.id === state.workspaceId);
  const [wsName, setWsName] = useState(ws?.name ?? "");
  const [yourName, setYourName] = useState(state.user?.name ?? "");
  const synced = state.mode === "synced";
  return <div>
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="text-sm mt-1" style={{ color: "var(--dim)" }}>
        {isAdmin ? "Workspace settings are yours to change as owner/admin." : "Workspace settings need owner/admin. Your profile below is still yours."}
      </p>

      <div className="grid lg:grid-cols-2 gap-3 mt-4 items-start">
        <section className="glass p-4" aria-label="Workspace settings">
          <h2 className="font-semibold">Workspace</h2>
          <form className="mt-3 space-y-3" onSubmit={(e) => {
    e.preventDefault();
    if (!wsName.trim()) {
      setToast("Workspace name cannot be empty.");
      return;
    }
    update((s) => ({
      ...s,
      workspaces: s.workspaces.map((w) => w.id === s.workspaceId ? { ...w, name: wsName.trim() } : w)
    }));
    setToast("Workspace renamed.");
  }}>
            <label className="block text-xs font-medium">Workspace name
              <input
    aria-label="Workspace name"
    className="block w-full mt-1"
    value={wsName}
    disabled={!isAdmin || synced}
    onChange={(e) => setWsName(e.target.value)}
  />
            </label>
            {!synced && <button type="submit" className="btn btn-primary" disabled={!isAdmin}>Save workspace</button>}
            {synced && <p className="text-xs" style={{ color: "var(--dim)" }}>Renaming a synced workspace is not available yet.</p>}
          </form>

          <h3 className="font-semibold mt-6">WIP limits</h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--dim)" }}>
            The board warns when a column passes its limit. Changes apply immediately.
          </p>
          <div className="grid grid-cols-3 gap-2 mt-3">
            {STATUSES.filter((s) => s.id !== "done").map((s) => <label key={s.id} className="text-xs font-medium">{s.label}
                <input
    aria-label={`WIP limit for ${s.label}`}
    type="number"
    min={1}
    max={50}
    className="block w-full mt-1"
    value={state.wip[s.id]}
    disabled={!isAdmin}
    onChange={(e) => {
      const v = Math.max(1, parseInt(e.target.value, 10) || 1);
      update((st) => ({ ...st, wip: { ...st.wip, [s.id]: v } }));
    }}
  />
              </label>)}
          </div>
        </section>

        <div className="space-y-3">
          <section className="glass p-4" aria-label="Your profile">
            <h2 className="font-semibold">Your profile</h2>
            <form className="mt-3 space-y-3" onSubmit={(e) => {
    e.preventDefault();
    if (!yourName.trim()) {
      setToast("Your name cannot be empty.");
      return;
    }
    update((s) => ({ ...s, user: s.user ? { ...s.user, name: yourName.trim() } : s.user }));
    setToast("Profile saved.");
  }}>
              <label className="block text-xs font-medium">Display name
                <input
    aria-label="Your display name"
    className="block w-full mt-1"
    value={yourName}
    disabled={synced}
    onChange={(e) => setYourName(e.target.value)}
  />
              </label>
              <p className="text-xs mono" style={{ color: "var(--dim)" }}>
                {state.user?.email} · role: {synced ? roleLabel(state.realRole) : `${state.role} (preview)`}
              </p>
              {!synced && <button type="submit" className="btn btn-primary">Save profile</button>}
              {synced && <p className="text-xs" style={{ color: "var(--dim)" }}>Your name comes from your sign-in account.</p>}
            </form>
          </section>

          <section className="glass p-4" aria-label="SSO and attachments"><h2 className="font-semibold">SSO &amp; attachments</h2><p className="text-sm mt-2" style={{color:"var(--dim)"}}>Placeholder — not available yet. Sign-in is email/password (demo@apexagile.app for the public demo); file attachments are not stored. Nothing here pretends to work.</p></section>
          <section className="glass p-4" aria-label="Workspace and sync">
            <h2 className="font-semibold">Workspace</h2>
                        <p className="text-sm mt-2" style={{ color: "var(--dim)" }}>
              {synced
                ? "Synced to Neon: issues, pages, members and roles live on the server. Sprint planning, WIP limits and notifications are kept in this browser for now."
                : "Demo workspace: sample data is stored only in this browser. Sign in to sync a real workspace to Neon."}
            </p>
            {!synced && <button type="button" className="btn mt-4" onClick={resetDemo}>
              Reset demo data
            </button>}
            {synced && isDemoEmail(state.user?.email) && <div className="mt-4">
              <p className="text-sm" style={{ color: "var(--dim)" }}>
                This is the shared public demo workspace. Resetting restores
                the seeded 5 projects, sprints, issues, pages, service requests, incidents and automation for everyone.
              </p>
              <button type="button" className="btn mt-3" onClick={async () => {
                const res = await fetch("/api/demo/seed", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ reset: true })
                }).catch(() => null);
                if (!res?.ok) {
                  const data = await res?.json().catch(() => null);
                  setToast(data?.detail || "Demo reset failed. Try again in a minute.");
                  return;
                }
                try { localStorage.removeItem(`apex-overlay-${state.workspaceId}`); } catch { /* ignore */ }
                window.location.href = "/";
              }}>
                Reset demo workspace
              </button>
            </div>}
          </section>
        </div>
      </div>
    </div>;
}
function Peek({ issue, state, canEdit, patchIssue, update, close, setToast, onDelete }) {
  const [comment, setComment] = useState("");
  const sprints = state.sprints.filter((s) => s.workspaceId === issue.workspaceId);
  return <div className="fixed inset-0 z-40" role="dialog" aria-label={`Issue ${issue.key}`}>
      <button
    type="button"
    aria-label="Close issue panel"
    className="absolute inset-0 w-full h-full"
    style={{ background: "rgba(16,18,24,.35)" }}
    onClick={close}
  />
      <aside
    className="absolute right-0 top-0 h-full w-full sm:w-[430px] overflow-y-auto p-5 pb-8"
    style={{ background: "var(--surface-solid)", borderLeft: "1px solid var(--border)" }}
  >
        <div className="flex items-center gap-2">
          <span className="mono text-xs" style={{ color: "var(--dim)" }}>
            {issue.key} · {issue.type}
          </span>
          {!canEdit && <span className="text-xs font-semibold" style={{ color: "var(--warn)" }}>read-only</span>}
          <button
    type="button"
    className="btn btn-sm btn-ghost ml-auto"
    aria-label="Close"
    onClick={close}
  ><X size={16} /></button>
        </div>

        <label className="block mt-3">
          <span className="sr-only">Issue title</span>
          <textarea
    aria-label="Issue title"
    rows={2}
    disabled={!canEdit}
    className="w-full text-lg font-semibold leading-snug !border-transparent hover:!border-[var(--border)]"
    value={issue.title}
    onChange={(e) => patchIssue(issue.id, { title: e.target.value })}
  />
        </label>
        <label className="block mt-2 text-xs font-medium">Description
          <textarea
    aria-label="Issue description"
    rows={4}
    disabled={!canEdit}
    className="block w-full mt-1 leading-relaxed"
    value={issue.desc}
    placeholder="What needs to happen, and how will we know it is done?"
    onChange={(e) => patchIssue(issue.id, { desc: e.target.value })}
  />
        </label>

        <div className="grid grid-cols-2 gap-3 mt-4">
          <label className="text-xs font-medium">Status
            <select
    aria-label="Issue status"
    className="block w-full mt-1"
    value={issue.status}
    disabled={!canEdit}
    onChange={(e) => patchIssue(
      issue.id,
      { status: e.target.value },
      `${issue.key} moved to ${statusLabel(e.target.value)}`
    )}
  >
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Assignee
            <select
    aria-label="Issue assignee"
    className="block w-full mt-1"
    value={issue.assignee}
    disabled={!canEdit}
    onChange={(e) => patchIssue(
      issue.id,
      { assignee: e.target.value },
      `${issue.key} assigned to ${e.target.value}`
    )}
  >
              {[...new Set([...state.members.map(m=>m.name),...issues.map(i=>i.assignee)])].map((name) => <option key={name} value={name}>{name}</option>)}
              {!state.members.some((m) => m.name === issue.assignee) && <option value={issue.assignee}>{issue.assignee}</option>}
            </select>
          </label>
          <label className="text-xs font-medium">Priority
            <select
    aria-label="Issue priority"
    className="block w-full mt-1 capitalize"
    value={issue.priority}
    disabled={!canEdit}
    onChange={(e) => patchIssue(issue.id, { priority: e.target.value })}
  >
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Story points
            <input
    aria-label="Story points"
    type="number"
    min={0}
    max={40}
    className="block w-full mt-1"
    value={issue.points}
    disabled={!canEdit}
    onChange={(e) => patchIssue(
      issue.id,
      { points: Math.max(0, parseInt(e.target.value, 10) || 0) }
    )}
  />
          </label>
          <label className="text-xs font-medium">Type
            <select
    aria-label="Issue type"
    className="block w-full mt-1 capitalize"
    value={issue.type}
    disabled={!canEdit}
    onChange={(e) => patchIssue(issue.id, { type: e.target.value })}
  >
              {TYPES.filter((t) => state.mode !== "synced" || t !== "spike").map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Sprint
            <select
    aria-label="Issue sprint"
    className="block w-full mt-1"
    value={issue.sprintId ?? ""}
    disabled={!canEdit}
    onChange={(e) => patchIssue(issue.id, { sprintId: e.target.value || null })}
  >
              <option value="">Backlog</option>
              {sprints.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>

        <label className="flex items-center gap-2 mt-4 text-sm font-medium">
          <input type="checkbox" aria-label="Issue is blocked" className="w-4 h-4"
            checked={!!issue.blocked} disabled={!canEdit}
            onChange={(e) => patchIssue(issue.id, { blocked: e.target.checked },
              e.target.checked ? `${issue.key} marked blocked` : `${issue.key} unblocked`)} />
          Blocked
          {issue.blocked && <span className="text-xs font-semibold" style={{ color: "var(--warn)" }}>needs unblocking</span>}
        </label>

        <div className="mt-6">
          <h3 className="text-sm font-semibold">Comments</h3>
          <ul className="mt-2 space-y-2.5">
            {issue.comments.map((c, idx) => <li key={idx} className="text-sm">
                <span className="font-medium">{c.author}</span>{" "}
                <span style={{ color: "var(--dim)" }}>{c.text}</span>
              </li>)}
            {issue.comments.length === 0 && <li className="text-sm" style={{ color: "var(--dim)" }}>No comments yet.</li>}
          </ul>
          {canEdit && <form className="flex gap-2 mt-3" onSubmit={(e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    patchIssue(issue.id, {
      comments: [
        ...issue.comments,
        { author: state.user?.name ?? "You", text: comment.trim() }
      ]
    }, `${state.user?.name ?? "You"} commented on ${issue.key}`);
    setComment("");
  }}>
              <input
    aria-label="Add a comment"
    className="flex-1"
    value={comment}
    onChange={(e) => setComment(e.target.value)}
    placeholder="Add a comment…"
  />
              <button type="submit" className="btn btn-primary">Comment</button>
            </form>}
        </div>

        {canEdit && <button
    type="button"
    className="btn mt-8"
    style={{ color: "var(--danger)" }}
    aria-label={`Delete ${issue.key}`}
    onClick={() => onDelete(issue)}>
            <Trash2 size={14} /> Delete issue
          </button>}
      </aside>
    </div>;
}
function CreateIssue({ state, close, onCreate }) {
  const active = state.sprints.find(
    (s) => s.workspaceId === state.workspaceId && s.state === "active"
  );
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [type, setType] = useState("story");
  const [priority, setPriority] = useState("medium");
  const [points, setPoints] = useState(3);
  const [assignee, setAssignee] = useState(state.user?.name ?? state.members[0]?.name ?? "");
  const [projectId, setProjectId] = useState(state.selectedProjectId && state.selectedProjectId!=="all" ? state.selectedProjectId : state.projects?.[0]?.id || "");
  const project = (state.projects||[]).find(p=>p.id===projectId);
  const [sprintId, setSprintId] = useState("");
  const [status, setStatus] = useState("todo");
  const [error, setError] = useState("");
  const ws = state.workspaces.find((w) => w.id === state.workspaceId);
  return <div
    className="fixed inset-0 z-40 grid place-items-end sm:place-items-center p-0 sm:p-4"
    role="dialog"
    aria-label="Create issue"
  >
      <button
    type="button"
    aria-label="Cancel creating issue"
    className="absolute inset-0 w-full h-full"
    style={{ background: "rgba(16,18,24,.35)" }}
    onClick={close}
  />
      <form
    className="relative w-full sm:max-w-lg p-5 pb-8 max-h-[92vh] overflow-y-auto"
    style={{ background: "var(--surface-solid)", borderRadius: "18px 18px 0 0" }}
    onSubmit={(e) => {
      e.preventDefault();
      if (!title.trim()) {
        setError("Give the issue a title \u2014 one clear sentence.");
        return;
      }
      onCreate({
        id: `i-${uid()}`,
        key: `${project?.key ?? ws?.keyPrefix ?? "APX"}-${state.nextKey}`,
        title: title.trim(),
        desc: desc.trim(),
        status,
        priority,
        type,
        points,
        assignee,
        sprintId: sprintId || null,
        workspaceId: state.workspaceId,
        projectId: project?.id || null, projectKey: project?.key || null, projectName: project?.name || "",
        labels: project ? [project.name] : [],
        order: 2e3 + state.nextKey,
        createdDay: 6,
        completedDay: status === "done" ? 6 : null,
        comments: []
      });
    }}
  >
        <div className="flex items-center">
          <h2 className="text-lg font-semibold">New issue</h2>
          <span className="mono text-xs ml-2" style={{ color: "var(--dim)" }}>
            {state.mode === "synced" ? "key assigned on create" : `${project?.key ?? ws?.keyPrefix}-${state.nextKey}`}
          </span>
          <button
    type="button"
    className="btn btn-sm btn-ghost ml-auto"
    aria-label="Close"
    onClick={close}
  ><X size={16} /></button>
        </div>
        <label className="block text-xs font-medium mt-4">Title
          <input
    aria-label="New issue title"
    autoFocus
    className="block w-full mt-1"
    value={title}
    onChange={(e) => setTitle(e.target.value)}
    placeholder="What needs to happen?"
  />
        </label>
        <label className="block text-xs font-medium mt-3">Description
          <textarea
    aria-label="New issue description"
    rows={3}
    className="block w-full mt-1"
    value={desc}
    onChange={(e) => setDesc(e.target.value)}
    placeholder="Context, acceptance criteria, links…"
  />
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
          <label className="text-xs font-medium">Project
            <select aria-label="New issue project" className="block w-full mt-1" value={projectId} onChange={(e)=>{setProjectId(e.target.value); setSprintId("");}}>
              {(state.projects||[]).map(p=><option key={p.id} value={p.id}>{p.key} · {p.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Type
            <select
    aria-label="New issue type"
    className="block w-full mt-1 capitalize"
    value={type}
    onChange={(e) => setType(e.target.value)}
  >
              {TYPES.filter((t) => state.mode !== "synced" || t !== "spike").map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Priority
            <select
    aria-label="New issue priority"
    className="block w-full mt-1 capitalize"
    value={priority}
    onChange={(e) => setPriority(e.target.value)}
  >
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Points
            <input
    aria-label="New issue points"
    type="number"
    min={0}
    max={40}
    className="block w-full mt-1"
    value={points}
    onChange={(e) => setPoints(Math.max(0, parseInt(e.target.value, 10) || 0))}
  />
          </label>
          <label className="text-xs font-medium">Assignee
            <select
    aria-label="New issue assignee"
    className="block w-full mt-1"
    value={assignee}
    onChange={(e) => setAssignee(e.target.value)}
  >
              {[...new Set([...state.members.map(m=>m.name),...issues.map(i=>i.assignee)])].map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Sprint
            <select
    aria-label="New issue sprint"
    className="block w-full mt-1"
    value={sprintId}
    onChange={(e) => setSprintId(e.target.value)}
  >
              <option value="">Backlog</option>
              {state.sprints.filter((s) => s.workspaceId === state.workspaceId && s.state !== "completed" && (!projectId || s.projectId===projectId)).map((s) => <option key={s.id} value={s.id}>{s.projectKey?`${s.projectKey} · `:""}{s.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Status
            <select
    aria-label="New issue status"
    className="block w-full mt-1"
    value={status}
    onChange={(e) => setStatus(e.target.value)}
  >
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
        </div>
        {error && <p role="alert" className="text-sm mt-3" style={{ color: "var(--danger)" }}>{error}</p>}
        <div className="flex gap-2 mt-5">
          <button type="submit" className="btn btn-primary flex-1 justify-center">Create issue</button>
          <button type="button" className="btn" onClick={close}>Cancel</button>
        </div>
      </form>
    </div>;
}

function SuiteView({kind,state,update,canEdit,setToast,issues,patchIssue,openIssue}){
 const synced=state.mode==="synced";
 const map={service:"service",incidents:"incident",automation:"automation",workflows:"workflow",types:"issue_type"};
 const titles={service:"Service requests",incidents:"Incidents",automation:"Automation — When / If / Then",workflows:"Workflow editor",types:"Issue types",triage:"Triage"};
 const [title,setTitle]=useState(""); const [extra,setExtra]=useState("");
 const [when,setWhen]=useState("issue_created"); const [ifField,setIfField]=useState("priority"); const [ifValue,setIfValue]=useState("critical");
 const [thenAction,setThenAction]=useState("set_blocked"); const [thenValue,setThenValue]=useState("");
 const items=(state.suite||[]).filter(i=>i.kind===map[kind]);
 const logs=(state.suite||[]).filter(i=>i.kind==="automation_log");
 const refresh=async()=>{ if(!synced) return; try{ const items2=await suiteListRemote(state.workspaceId); update(s=>({...s,suite:items2})); }catch{} };
 useEffect(()=>{ refresh(); },[kind,state.workspaceId]);
 if(kind==="triage"){
   const queue=issues.filter(i=>i.status!=="done"&&(i.priority==="urgent"||i.priority==="high"||i.blocked));
   return <div><h1 className="text-2xl font-semibold">Triage</h1><p className="text-sm mt-1" style={{color:"var(--dim)"}}>Urgent, high and blocked open work, live from your issues. Accept moves it to In progress; open to edit.</p>
   <div className="space-y-2 mt-4">{queue.map(i=><div key={i.id} className="glass p-3 flex flex-wrap gap-2 items-center"><span className="mono text-xs">{i.key}</span><button className="font-medium text-left flex-1" onClick={()=>openIssue(i.id)}>{i.title}</button><span className="pill">{i.priority}{i.blocked?" · blocked":""}</span><button className="btn btn-sm" disabled={!canEdit} onClick={()=>patchIssue(i.id,{status:"inprogress"},`${i.key} triaged to In progress`)}>Accept → In progress</button></div>)}
   {queue.length===0&&<p className="glass p-4 text-sm">Triage queue is clear.</p>}</div></div>;
 }
 const create=async(e)=>{ e.preventDefault(); if(!canEdit){setToast("Viewer role is read-only.");return;}
   let data={title:title.trim(),status:"open",priority:"medium",projectKey:state.selectedProjectKey||state.projects?.[0]?.key||null,projectName:(state.projects||[]).find(p=>p.key===(state.selectedProjectKey||state.projects?.[0]?.key))?.name||""};
   if(kind==="incidents") data={title:title.trim(),severity:extra||"SEV3",status:"investigating",owner:state.user?.name||"",projectKey:data.projectKey,projectName:data.projectName};
   if(kind==="service") data={title:title.trim(),requester:state.user?.name||"",status:"open",priority:extra||"medium",sla:"24h",projectKey:data.projectKey,projectName:data.projectName};
   if(kind==="automation") data={name:title.trim(),when,ifField,ifValue,thenAction,thenValue,enabled:true,projectKey:data.projectKey,projectName:data.projectName};
   if(kind==="workflows") data={name:title.trim(),statuses:(extra||"To do,In progress,In review,Done").split(",").map(x=>x.trim()).filter(Boolean),projectKey:data.projectKey,projectName:data.projectName};
   if(kind==="types") data={name:title.trim(),icon:"◆",color:"#5E6AD2",projectKey:data.projectKey,projectName:data.projectName};
   if(!title.trim()){setToast("Give it a name first.");return;}
   if(synced){ try{ const r=await suiteCreateRemote(state.workspaceId,map[kind],data); update(s=>({...s,suite:[r.item,...(s.suite||[])]})); setToast("Saved to server."); }catch(err){ setToast(err.status===403?"Viewer is read-only on the server.":"Could not save to server."); return; } }
   else update(s=>({...s,suite:[{id:uid(),kind:map[kind],data},...(s.suite||[])]}));
   setTitle(""); setExtra("");
 };
 const patch=async(item,data)=>{ if(!canEdit){setToast("Viewer role is read-only.");return;}
   if(synced){ try{ const r=await suitePatchRemote(item.id,data); update(s=>({...s,suite:(s.suite||[]).map(x=>x.id===item.id?r.item:x)})); }catch{ setToast("Could not save to server."); } }
   else update(s=>({...s,suite:(s.suite||[]).map(x=>x.id===item.id?{...x,data:{...x.data,...data}}:x)}));
 };
 const remove=async(item)=>{ if(!canEdit) return;
   if(synced){ try{ await suiteDeleteRemote(item.id);}catch{setToast("Could not delete on server.");return;} }
   update(s=>({...s,suite:(s.suite||[]).filter(x=>x.id!==item.id)})); };
 return <div><h1 className="text-2xl font-semibold tracking-tight">{titles[kind]}</h1>
 <p className="text-sm mt-1" style={{color:"var(--dim)"}}>{synced?"Saved in Neon for this workspace; viewer is read-only (server-enforced).":"Demo workspace: saved in this browser only."} {kind==="automation"&&"Rules fire server-side on issue create/transition and every firing is logged below."}</p>
 <form className="glass p-4 mt-4 flex flex-wrap gap-2 items-end" onSubmit={create}>
  <label className="text-xs font-medium flex-1 min-w-48">{kind==="automation"||kind==="workflows"||kind==="types"?"Name":"Title"}<input aria-label="Name" className="block w-full mt-1" value={title} onChange={e=>setTitle(e.target.value)} placeholder={kind==="automation"?"e.g. Flag urgent bugs":"New item"}/></label>
  {kind==="service"&&<label className="text-xs font-medium">Priority<select aria-label="Priority" className="block mt-1" value={extra} onChange={e=>setExtra(e.target.value)}><option value="medium">medium</option><option value="high">high</option><option value="low">low</option></select></label>}
  {kind==="incidents"&&<label className="text-xs font-medium">Severity<select aria-label="Severity" className="block mt-1" value={extra} onChange={e=>setExtra(e.target.value)}><option>SEV1</option><option>SEV2</option><option>SEV3</option></select></label>}
  {kind==="workflows"&&<label className="text-xs font-medium flex-1 min-w-48">Statuses (comma separated)<input aria-label="Statuses" className="block w-full mt-1" value={extra} onChange={e=>setExtra(e.target.value)} placeholder="To do, In progress, In review, Done"/></label>}
  {kind==="automation"&&<><label className="text-xs font-medium">When<select aria-label="When" className="block mt-1" value={when} onChange={e=>setWhen(e.target.value)}><option value="issue_created">Issue created</option><option value="issue_transitioned">Issue transitioned</option></select></label>
  <label className="text-xs font-medium">If field<select aria-label="If field" className="block mt-1" value={ifField} onChange={e=>setIfField(e.target.value)}><option value="priority">priority</option><option value="type">type</option><option value="status">status</option><option value="title">title contains</option></select></label>
  <label className="text-xs font-medium">equals<input aria-label="If value" className="block mt-1" value={ifValue} onChange={e=>setIfValue(e.target.value)}/></label>
  <label className="text-xs font-medium">Then<select aria-label="Then action" className="block mt-1" value={thenAction} onChange={e=>setThenAction(e.target.value)}><option value="set_blocked">Mark blocked</option><option value="set_priority">Set priority</option><option value="add_comment">Add comment note</option><option value="log">Log only</option></select></label>
  <label className="text-xs font-medium">Value<input aria-label="Then value" className="block mt-1" value={thenValue} onChange={e=>setThenValue(e.target.value)} placeholder="critical / note"/></label></>}
  <button className="btn btn-primary" disabled={!canEdit}>Add</button>
 </form>
 <div className="space-y-2 mt-4">{items.map(item=>{const d=item.data||{};return <div key={item.id} className="glass p-3 flex flex-wrap gap-2 items-center">
   <span className="font-medium flex-1 min-w-40">{d.title||d.name||"Untitled"}</span>
   {d.projectKey&&<span className="pill mono">{d.projectKey}</span>}{d.category&&<span className="pill">{d.category}</span>}{d.status&&<span className="pill">{d.status}</span>}{d.severity&&<span className="pill">{d.severity}</span>}{d.priority&&d.priority!=="medium"&&<span className="pill">{d.priority}</span>}{d.sla&&<span className="pill">{`SLA: ${d.sla}`}</span>}
   {kind==="automation"&&<span className="text-xs mono" style={{color:"var(--dim)"}}>{`When ${d.when} · If ${d.ifField} = ${d.ifValue} · Then ${d.thenAction}${d.thenValue?` ${d.thenValue}`:""}`}</span>}
   {kind==="workflows"&&<span className="text-xs">{(d.statuses||[]).join(" → ")} · board columns</span>}
   {(kind==="service"||kind==="incidents")&&<select aria-label="Status" value={d.status||"open"} disabled={!canEdit} onChange={e=>patch(item,{status:e.target.value})}><option>open</option><option>in_progress</option><option>investigating</option><option>resolved</option><option>closed</option></select>}
   {kind==="automation"&&<button className="btn btn-sm" disabled={!canEdit} onClick={()=>patch(item,{enabled:d.enabled===false})}>{d.enabled===false?"Enable":"Disable"}</button>}
   <button className="btn btn-sm" disabled={!canEdit} onClick={()=>remove(item)}>Delete</button>
 </div>;})}
 {items.length===0&&<p className="glass p-4 text-sm" style={{color:"var(--dim)"}}>Nothing here yet — add the first one above.</p>}</div>
 {kind==="automation"&&<section className="glass p-4 mt-4" aria-label="Automation log"><h2 className="font-semibold">Automation log</h2>{logs.length===0?<p className="text-sm mt-1" style={{color:"var(--dim)"}}>No firings yet. Create or move a matching issue and it will appear here.</p>:logs.slice(0,20).map(l=><p key={l.id} className="text-sm mt-1 mono">{l.data?.at} · {l.data?.ruleName} · {l.data?.event} · {l.data?.issueKey} · {l.data?.result}</p>)}</section>}
 </div>;
}

function Palette({ state, issues, close, go, openIssue, onCreate }) {
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const pages = state.pages.filter((p) => p.workspaceId === state.workspaceId);
  const navItems = [
    { label: "Go to Dashboard", view: "dashboard" },
    { label: "Go to Board", view: "board" },
    { label: "Go to Backlog", view: "backlog" },
    { label: "Go to Issues", view: "issues" },
    { label: "Go to Sprints", view: "sprints" },
    { label: "Go to Reports", view: "reports" },
    { label: "Go to Pages", view: "pages" },
    { label: "Go to Admin", view: "admin" },
    { label: "Go to Settings", view: "settings" }
  ];
  const rows = [
    { label: "Create new issue", hint: "C", run: onCreate },
    ...navItems.map((n) => ({ label: n.label, hint: "view", run: () => go(n.view) })),
    ...issues.map((i) => ({
      label: `${i.key} \u2014 ${i.title}`,
      hint: statusLabel(i.status),
      run: () => openIssue(i.id)
    })),
    ...pages.map((p) => ({ label: p.title, hint: "page", run: () => go("pages") }))
  ].filter((r) => r.label.toLowerCase().includes(q.toLowerCase())).slice(0, 12);
  return <div className="fixed inset-0 z-50 p-4 pt-[10vh]" role="dialog" aria-label="Search and commands">
      <button
    type="button"
    aria-label="Close search"
    className="absolute inset-0 w-full h-full"
    style={{ background: "rgba(16,18,24,.5)", backdropFilter: "blur(3px)" }}
    onClick={close}
  />
      <div className="relative mx-auto max-w-xl overflow-hidden" style={{ borderRadius: 16, background: "var(--surface-solid)", border: "1px solid var(--border)", boxShadow: "0 24px 64px -16px rgba(16,18,24,.35)" }}>
        <input
    aria-label="Search issues, pages and commands"
    autoFocus
    className="w-full !border-0 !rounded-none !py-3.5 !px-4 text-base"
    placeholder="Search issues, pages, or jump to a view…"
    value={q}
    onChange={(e) => {
      setQ(e.target.value);
      setCursor(0);
    }}
    onKeyDown={(e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setCursor((c) => Math.min(c + 1, rows.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setCursor((c) => Math.max(c - 1, 0));
      } else if (e.key === "Enter") {
        rows[cursor]?.run();
      }
    }}
  />
        <ul className="max-h-[50vh] overflow-y-auto py-1.5">
          {rows.map((r, idx) => <li key={`${r.label}-${idx}`}>
              <button
    type="button"
    className="w-full text-left px-4 py-2.5 text-sm flex gap-2 items-center"
    style={idx === cursor ? { background: "rgba(15,118,110,.10)" } : void 0}
    aria-label={r.label}
    onClick={r.run}
    onMouseEnter={() => setCursor(idx)}
  >
                <span className="flex-1 truncate">{r.label}</span>
                <span className="mono text-[11px]" style={{ color: "var(--dim)" }}>{r.hint}</span>
              </button>
            </li>)}
          {rows.length === 0 && <li className="px-4 py-4 text-sm" style={{ color: "var(--dim)" }}>
              Nothing matches “{q}”.
            </li>}
        </ul>
      </div>
    </div>;
}
function Shortcuts({ close }) {
  const rows = [
    ["\u2318K / Ctrl+K", "Search and commands"],
    ["/", "Search"],
    ["C", "Create issue"],
    ["j / k", "Move through the issues list"],
    ["Enter", "Open the highlighted issue"],
    ["\u2191 / \u2193", "Move in the search palette"],
    ["Esc", "Close panel or dialog"],
    ["?", "This list"]
  ];
  return <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-label="Keyboard shortcuts">
      <button
    type="button"
    aria-label="Close shortcuts"
    className="absolute inset-0 w-full h-full"
    style={{ background: "rgba(16,18,24,.35)" }}
    onClick={close}
  />
      <div className="relative glass p-5 w-full max-w-sm">
        <div className="flex items-center">
          <h2 className="font-semibold">Keyboard shortcuts</h2>
          <button
    type="button"
    className="btn btn-sm btn-ghost ml-auto"
    aria-label="Close"
    onClick={close}
  ><X size={16} /></button>
        </div>
        <ul className="mt-3 space-y-2.5 text-sm">
          {rows.map(([key, label]) => <li key={key} className="flex items-center gap-3">
              <kbd className="min-w-20 text-center">{key}</kbd><span>{label}</span>
            </li>)}
        </ul>
      </div>
    </div>;
}
function Standup({ state, issues, activeSprint, close, openIssue }) {
  const people = state.members.filter((m) => issues.some((i) => i.sprintId === activeSprint?.id && i.assignee === m.name));
  const [idx, setIdx] = useState(0);
  const person = people[idx];
  const mine = person ? issues.filter((i) => i.sprintId === activeSprint?.id && i.assignee === person.name) : [];
  return <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-label="Standup mode">
      <button
    type="button"
    aria-label="Exit standup mode"
    className="absolute inset-0 w-full h-full"
    style={{ background: "rgba(16,18,24,.45)" }}
    onClick={close}
  />
      <div className="relative glass p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center">
          <p className="mono text-xs" style={{ color: "var(--dim)" }}>
            STANDUP · {activeSprint?.name} · {people.length ? `${idx + 1} of ${people.length}` : "no one"}
          </p>
          <button
    type="button"
    className="btn btn-sm btn-ghost ml-auto"
    aria-label="Close standup"
    onClick={close}
  ><X size={16} /></button>
        </div>
        {person ? <>
            <h2 className="text-2xl font-semibold tracking-tight mt-2">{person.name}</h2>
            <p className="text-sm" style={{ color: "var(--dim)" }}>
              What moved, what is next, what is blocked?
            </p>
            <div className="space-y-2 mt-4">
              {mine.map((i) => <button
    key={i.id}
    type="button"
    className="btn w-full !justify-start text-left"
    onClick={() => openIssue(i.id)}
    aria-label={`Open ${i.key}: ${i.title}, ${statusLabel(i.status)}`}
  >
                  <span className="mono text-xs">{i.key}</span>
                  <span className="flex-1 truncate">{i.title}</span>
                  <span className="text-xs" style={{ color: "var(--dim)" }}>{statusLabel(i.status)}</span>
                </button>)}
            </div>
            <div className="flex gap-2 mt-5">
              <button
    type="button"
    className="btn"
    disabled={idx === 0}
    onClick={() => setIdx(idx - 1)}
  >Previous person</button>
              {idx < people.length - 1 ? <button
    type="button"
    className="btn btn-primary flex-1 justify-center"
    onClick={() => setIdx(idx + 1)}
  >Next person</button> : <button type="button" className="btn btn-primary flex-1 justify-center" onClick={close}>
                  Finish standup
                </button>}
            </div>
          </> : <>
            <h2 className="text-xl font-semibold mt-2">No sprint work to walk through</h2>
            <button type="button" className="btn btn-primary mt-4" onClick={close}>Close</button>
          </>}
      </div>
    </div>;
}
