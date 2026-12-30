"use client";
// Revamp A port: approved mockup UI (LocalMind-quiet glass + B keyboard
// model) wired to the real /api/ws/* routes when signed in, and to the
// labelled local Demo workspace when exploring. See ./api.js for modes.
import { useEffect, useMemo, useRef, useState } from "react";
// Recharts is code-split: it is only fetched (dynamic import in <Chart>
// below) when a Dashboard/Reports chart actually mounts, so the landing
// page, board and backlog never pay for the chart bundle.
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
  Sun,
  Moon,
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
  roleLabel, setMemberRoleRemote, issueDetailRemote, createSprintRemote, patchSprintRemote, suiteCreateRemote, suiteDeleteRemote, suiteListRemote, suitePatchRemote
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
    return <div className="min-h-screen"><ApexStyles />
        <div className="mx-auto max-w-[1100px] px-4 pt-10" role="status" aria-label="Opening Apex Agile">
          <div className="flex items-center gap-3"><ApexMark /><div className="apex-skel h-5 w-40" /></div>
          <div className="apex-skel h-9 w-72 max-w-full mt-10" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
            {[0,1,2,3].map((i) => <div key={i} className="apex-skel h-24" />)}
          </div>
          <div className="apex-skel h-56 mt-3" />
          <p className="text-sm mt-4" style={{ color: "var(--dim)" }}>Opening Apex Agile — finding your peak…</p>
        </div>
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
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [standupOpen, setStandupOpen] = useState(false);
  const [issueFilter, setIssueFilter] = useState({});
  const [toast, setToast] = useState("");
  const [theme, setTheme] = useState(() => {
    if (typeof document === "undefined") return "light";
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  });
  const [wsBusy, setWsBusy] = useState(false);
  // "" = not chosen yet: defaults to Northwind (NW) / first project once
  // projects load. "all" is an explicit user choice (portfolio view).
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const pendingPatches = useRef({});
  const creatingRef = useRef(false);
  const synced = state.mode === "synced";
  const canEdit = state.role !== "viewer";
  const isAdmin = state.role === "owner" || state.role === "admin";
  const ws = state.workspaces.find((w) => w.id === state.workspaceId) ?? state.workspaces[0];
  const projects = useMemo(() => {
    const listed = (state.projects || []).filter((p) => !p.workspaceId || p.workspaceId === state.workspaceId);
    const base = listed.length ? listed
      : [...new Map(state.issues.filter(i=>i.workspaceId===state.workspaceId).map(i=>[i.projectId||i.projectKey,{id:i.projectId||i.projectKey,key:i.projectKey||"APX",name:i.projectName||i.projectKey||"Project",workspaceId:state.workspaceId}])).values()];
    // Northwind first, then alphabetical: the default project is stable.
    return [...base].sort((a,b)=> (a.key==="NW"?0:1)-(b.key==="NW"?0:1) || String(a.name).localeCompare(String(b.name)));
  }, [state.projects, state.issues, state.workspaceId]);
  const defaultProject = projects.find((p) => p.key === "NW") || projects[0] || null;
  const effectiveProjectId = selectedProjectId === "all" ? "all"
    : (projects.find((p) => p.id === selectedProjectId)?.id || defaultProject?.id || "all");
  const isPortfolio = effectiveProjectId === "all";
  const selectedProject = projects.find((p) => p.id === effectiveProjectId) || null;
  // Set the default once projects load; also repairs a stale id left over
  // from another workspace. An explicit "all" is never overridden.
  useEffect(() => {
    if (projects.length && selectedProjectId !== "all" && !projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(defaultProject.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, selectedProjectId]);
  const inProject = (projectId, projectKey) => isPortfolio || projectId === effectiveProjectId || (selectedProject && projectKey === selectedProject.key);
  const portfolioIssues = useMemo(
    () => state.issues.filter((i) => i.workspaceId === state.workspaceId),
    [state.issues, state.workspaceId]);
  const portfolioSprints = useMemo(
    () => state.sprints.filter((sp) => sp.workspaceId === state.workspaceId),
    [state.sprints, state.workspaceId]);
  const wsIssues = useMemo(
    () => state.issues.filter((i) => i.workspaceId === state.workspaceId && inProject(i.projectId, i.projectKey)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.issues, state.workspaceId, effectiveProjectId, projects]
  );
  const viewState = useMemo(() => ({
    ...state,
    projects,
    selectedProjectId: effectiveProjectId,
    selectedProjectKey: selectedProject?.key || null,
    isPortfolio,
    portfolioIssues,
    portfolioSprints,
    sprints: state.sprints.filter((s) => s.workspaceId === state.workspaceId && (!s.projectId && !s.projectKey || inProject(s.projectId, s.projectKey))),
    pages: state.pages.filter((p) => p.workspaceId === state.workspaceId && (!p.projectKey || inProject(null, p.projectKey))),
    suite: (state.suite || []).filter((i) => !i.data?.projectKey || inProject(null, i.data.projectKey)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [state, projects, effectiveProjectId, portfolioIssues, portfolioSprints]);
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
    setSelectedProjectId("");
    if (!synced) {
      update((s) => ({ ...s, workspaceId: id }));
      return;
    }
    persistState(state);
    setWsBusy(true);
    try {
      setState(await loadWorkspaceData(state.user, state.workspaces, id, state.projects || [])); setSelectedProjectId("");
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
      setSelectedProjectId("");
      setView("board");
      setToast(`Demo workspace “${name}” created.`);
      return true;
    }
    persistState(state);
    setWsBusy(true);
    try {
      const res = await createWorkspaceRemote(name);
      const entry = { id: res.workspace.id, name: res.workspace.name, role: "owner", keyPrefix: "APX" };
      setState(await loadWorkspaceData(state.user, [...state.workspaces, entry], entry.id, state.projects || [])); setSelectedProjectId("");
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
    setSelectedProjectId("");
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
      next.activity = [`Imported ${issueLabel(res.imported)} from Jira CSV`, ...next.activity].slice(0, 30);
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
        setSelectedProjectId("");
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
  const sprintApi = !synced ? null : {
    create: async (name, goal, projectId) => { const sp=await createSprintRemote(state.workspaceId,{name,goal,project_id:projectId}); return {id:sp.id,name:sp.name,goal:sp.goal||"",workspaceId:state.workspaceId,projectId:sp.project_id,projectKey:sp.project_key,projectName:sp.project_name,state:sp.state,startLabel:"",endLabel:""}; },
    patch: (id,data)=>patchSprintRemote(id,data),
  };
  const peek = peekId ? state.issues.find((i) => i.id === peekId) : void 0;
  return <div className="min-h-screen">
      <div className="mx-auto max-w-[1400px] px-3 sm:px-5 pb-24 pt-2">
        {
    /* Top bar */
  }
        <header className="apex-header">
          <div className="apex-header-left">
            <span className="apex-brand"><ApexMark size={30} /><span className="apex-brand-name">Apex</span></span>
            <span aria-hidden="true" className="apex-crumb-sep">/</span>
            <select
    aria-label="Workspace"
    value={state.workspaceId}
    disabled={wsBusy}
    onChange={(e) => switchWorkspace(e.target.value)}
    className="header-select workspace-select !py-1.5 font-semibold" title={ws?.name}
  >
              {state.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <CreateWorkspace canCreate={synced ? true : canEdit} onCreate={createWorkspace} setToast={setToast} />
            <span aria-hidden="true" className="apex-crumb-sep">/</span>
            <select aria-label="Project" value={effectiveProjectId} onChange={(e)=>{setSelectedProjectId(e.target.value); setPeekId(null);}} className="header-select project-select !py-1.5 font-medium" title={effectiveProjectId === "all" ? "All projects · portfolio" : projects.find((p) => p.id === effectiveProjectId) ? `${projects.find((p) => p.id === effectiveProjectId).key} · ${projects.find((p) => p.id === effectiveProjectId).name}` : "Pick a project"}>
              <option value="all">All projects · portfolio ({projects.length})</option>
              {projectOptions(projects).map(p=><option key={p.id} value={p.id}>{p.key} · {p.name}</option>)}
            </select>
          </div>
          <div className="apex-header-actions">
            <button type="button" className="apex-search" onClick={() => setPaletteOpen(true)} aria-label="Search or jump to (Command K)">
              <Search size={15} aria-hidden="true" /> <span className="apex-search-label">Search or jump to…</span> <kbd>⌘K</kbd>
            </button>
            <button
    type="button"
    className="apex-icon-btn relative"
    onClick={() => setNoticesOpen((v) => !v)}
    aria-label={`Notifications, ${unread} unread`}
  >
              <Bell size={15} />
              {unread > 0 && <span
    className="absolute -top-1 -right-1 text-[10px] font-bold rounded-full px-1"
    style={{ background: "var(--danger)", color: "#fff" }}
  >{unread}</span>}
            </button>
            {!synced && <>
                <span className="header-user-chip mono text-xs px-2 py-1.5 rounded-full whitespace-nowrap" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--dim)" }}>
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
            <button type="button" className="apex-icon-btn theme-toggle" aria-label="Toggle light or dark theme" title="Toggle light / dark theme" onClick={() => { const cur=document.documentElement.dataset.theme==="dark"?"light":"dark"; document.documentElement.dataset.theme=cur; try{localStorage.setItem("apex-theme",cur)}catch{} setTheme(cur); setToast(`Theme: ${cur}`); }}>{theme === "dark" ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}</button>
            <button type="button" className="btn btn-sm btn-primary apex-create" disabled={!canEdit}
              onClick={() => setCreateOpen(true)} title="Create issue (C)" aria-label="Create issue, shortcut C">
              <Plus size={14} aria-hidden="true" /> Create
              <kbd className="hidden lg:inline shortcut-hint" aria-hidden="true">C</kbd>
            </button>
            <div className="relative">
              <button type="button" className="avatar-menu-btn" aria-haspopup="menu" aria-expanded={userMenuOpen}
                aria-label={`Account menu for ${state.user.name || state.user.email}`}
                title={`${state.user.name || state.user.email} · ${synced ? roleLabel(state.realRole) : "Demo"}`}
                onClick={() => setUserMenuOpen((v) => !v)} onKeyDown={(e) => { if (e.key === "Escape") setUserMenuOpen(false); }}>
                {initials(state.user.name || state.user.email)}
              </button>
              {userMenuOpen && <div className="user-menu glass" role="menu" onKeyDown={(e) => { if (e.key === "Escape") setUserMenuOpen(false); }} aria-label="Account">
                <div className="px-3 py-2 min-w-0">
                  <p className="text-sm font-semibold truncate" title={state.user.name}>{state.user.name}</p>
                  <p className="text-xs truncate" style={{ color: "var(--dim)" }} title={state.user.email}>{state.user.email}</p>
                  <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>
                    {synced ? `${roleLabel(state.realRole)} · Synced to Neon` : "Demo workspace"}
                  </p>
                </div>
                <button type="button" role="menuitem" className="user-menu-item"
                  onClick={() => { setUserMenuOpen(false); signOut(); }}>
                  {synced ? "Sign out" : "Exit demo"}
                </button>
              </div>}
            </div>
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
            <div className="flex gap-1 overflow-x-auto pb-1 md:grid md:grid-cols-1 md:overflow-visible md:pb-0">
              {nav.map((item) => {
    const locked = item.adminOnly && !isAdmin;
    return <button
      key={item.id}
      type="button"
      className={`navitem shrink-0 !w-auto md:!w-full ${view === item.id ? "active" : ""}`}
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
              <p className="mono">{selectedProject ? `${selectedProject.key} · ${selectedProject.name}` : `${projects.length} projects · portfolio`} · {activeSprint ? activeSprint.name : "no active sprint"}</p>
              <p className="mt-2 flex items-center gap-1.5 flex-wrap"><span>Press</span><kbd>?</kbd><span>for shortcuts.</span></p>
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
    portfolio={isPortfolio}
    onProject={(id)=>{setSelectedProjectId(id); setView("board");}}
  />}
            {isPortfolio && projects.length > 0 && ["board","backlog","sprints"].includes(view) && <Portfolio
    projects={projects}
    issues={portfolioIssues}
    sprints={portfolioSprints}
    view={view}
    onSelect={(id)=>{setSelectedProjectId(id); setPeekId(null);}}
    go={setView}
  />}
            {view === "board" && (!isPortfolio || projects.length === 0) && <Board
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
            {view === "backlog" && (!isPortfolio || projects.length === 0) && <Backlog
    state={viewState}
    issues={wsIssues}
    canEdit={canEdit}
    update={update}
    patchIssue={patchIssue}
    openIssue={setPeekId}
    setToast={setToast} sprintApi={sprintApi}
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
            {view === "sprints" && (!isPortfolio || projects.length === 0) && <Sprints
    state={viewState}
    issues={wsIssues}
    canEdit={canEdit}
    update={update}
    openIssue={setPeekId}
    setToast={setToast}
    drill={drill} sprintApi={sprintApi}
  />}
            {view === "reports" && <Reports
    state={viewState}
    issues={wsIssues}
    activeSprint={activeSprint}
    drill={drill}
    projects={projects}
    portfolioIssues={portfolioIssues}
    portfolioSprints={portfolioSprints}
    selectedProjectId={effectiveProjectId}
    onSelectProject={(id)=>{setSelectedProjectId(id); setPeekId(null);}}
    onOpenProject={(id)=>{setSelectedProjectId(id); setView("board");}}
  />}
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
    return <button type="button" className="apex-icon-btn" disabled={!canCreate} aria-label="Create workspace" title="Create workspace" onClick={() => setOpen(true)}>
        <Plus size={16} />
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
              Sprint work your<br />clients can see.
            </h1>
            <p className="mt-4 text-base leading-relaxed max-w-md" style={{ color: "var(--dim)" }}>
              Built for Indian IT-services teams, agencies and startups of
              10–100 people running client projects. Board, backlog, sprints,
              reports and docs in one calm place — and client guests are
              free, so the client watches the board instead of asking for
              another status deck.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm">
              {[
                "Client guests are free: invite the client as a viewer and they follow progress themselves — no paid seat just to see status.",
                "One project at a time for the board and backlog; All projects is a portfolio view across every client, not one giant board.",
                "Reports are derived from your issues — burndown, velocity, flow. Click any chart to see the work behind it.",
                "Owner, admin, scrum master, developer, QA and viewer roles, enforced on the server.",
                "Keyboard first: ⌘K search, C to create, j/k to move, ? for the full list. Import your backlog from Jira CSV."
              ].map((line) => <li key={line} className="flex gap-2.5">
                  <span className="mt-[7px] w-1.5 h-1.5 rounded-full shrink-0" style={{ background: "var(--accent)" }} />
                  <span>{line}</span>
                </li>)}
            </ul>
            
            <div className="glass p-4 mt-8" aria-label="Demo board preview">
              <p className="mono text-xs mb-3" style={{ color: "var(--dim)" }}>
                Sample demo data (Northwind) — not a real customer workspace · {active?.name} · {active?.goal}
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
                            {i.key} · {ptsLabel(i.points)}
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
                Seeded with sample projects and sprint history so Reports
                have data to show. It is a shared demo — anyone can reset
                it from Settings, so do not put real work in it.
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

/* ---- shared helpers (portfolio, capacity, reports) ---- */
const sumPts = (list) => list.reduce((a, i) => a + (i.points || 0), 0);
const ptsLabel = (n) => `${n} ${n === 1 ? "pt" : "pts"}`;
const issueLabel = (n) => `${n} ${n === 1 ? "issue" : "issues"}`;
const PRI_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };
const keyNum = (i) => { const n = parseInt(String(i.key || "").split("-").pop(), 10); return Number.isFinite(n) ? n : 0; };
// Sprint window from real dates so board + reports agree: day 0 = start
// date, today = elapsed days, length = inclusive duration.
function sprintWindow(sprint) {
  const start = sprint?.startsOn ? Date.parse(sprint.startsOn) : NaN;
  const end = sprint?.endsOn ? Date.parse(sprint.endsOn) : NaN;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  const length = Math.round((end - start) / 86400000) + 1;
  const today = Math.max(0, Math.min(length - 1, Math.floor((Date.now() - start) / 86400000)));
  return { start, end, length, today };
}
const normStatus = (v) => {
  const n = String(v || "todo").toLowerCase().replace(/[\s-]+/g, "_");
  return ({ to_do: "todo", todo: "todo", in_progress: "inprogress", inprogress: "inprogress",
    in_review: "inreview", inreview: "inreview", done: "done" })[n] || slugStatus(v);
};
const issueInProject = (i, proj) => !!proj && (i.projectId === proj.id || i.projectKey === proj.key);
function sprintProjectKey(sprint, issues) {
  if (sprint.projectKey) return sprint.projectKey;
  const counts = {};
  issues.filter((i) => i.sprintId === sprint.id).forEach((i) => {
    if (i.projectKey) counts[i.projectKey] = (counts[i.projectKey] || 0) + 1;
  });
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}
const sprintInProject = (sprint, proj, issues) =>
  !!proj && (sprint.projectId === proj.id || sprintProjectKey(sprint, issues) === proj.key);

// Dropdown hygiene: one canonical list for people/projects/sprints.
// Demo seed people live on issue labels, real members live in memberships,
// and every project reuses sprint names (Sprint 12 exists in NW and MOB),
// so raw merges duplicate people and sprint labels. Dedupe by stable id
// first, then normalised name, and always scope sprints to one project.
const normName = (v) => String(v || "").trim().replace(/\s+/g, " ").toLowerCase();
function peopleOptions(state, extra = []) {
  const byKey = new Map();
  const add = (raw, identity = "") => {
    const name = String(raw || "").trim().replace(/\s+/g, " ");
    if (!name) return;
    const key = normName(name);
    if (!byKey.has(key)) byKey.set(key, { name, identity: String(identity || key) });
  };
  (state?.members || []).forEach((m) => add(m.name, m.id || m.email));
  add(state?.user?.name, state?.user?.id || state?.user?.email);
  (state?.issues || []).forEach((i) => { add(i.assignee); add(i.reporter); });
  (extra || []).forEach((name) => add(name));
  return [...byKey.values()].map((x) => x.name)
    .sort((a, b) => (a === "Unassigned") - (b === "Unassigned") || a.localeCompare(b));
}
function projectOptions(projects) {
  const seen = new Set();
  return (projects || []).filter((proj) => {
    const key = proj.id || normName(`${proj.key} ${proj.name}`);
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  });
}
const sprintNum = (sp) => { const m = String(sp?.name || "").match(/(\d+)\s*$/); return m ? Number(m[1]) : 0; };
const sprintDate = (sp) => {
  const t = Date.parse(sp?.startsOn || sp?.starts_on || "");
  return Number.isFinite(t) ? t : 0;
};
function compareSprints(a, b) {
  const rank = { active: 0, planned: 1, upcoming: 1, completed: 2 };
  const da = sprintDate(a), db = sprintDate(b);
  const na = sprintNum(a), nb = sprintNum(b);
  return (rank[a.state] ?? 3) - (rank[b.state] ?? 3)
    // Dated sprints first in date order; undated (newly created) after,
    // by sprint number, unnumbered legacy names last. Undated used to
    // sort as epoch 0 and jump ahead of Sprint 17.
    || (da && db ? da - db : da ? -1 : db ? 1 : 0)
    || (na && nb ? na - nb : na ? -1 : nb ? 1 : 0)
    || String(a.name || "").localeCompare(String(b.name || ""), undefined, { numeric: true })
    || String(a.id).localeCompare(String(b.id));
}
function dedupeSprints(sprints, currentId = null) {
  const byId = new Map();
  (sprints || []).forEach((sp) => { if (sp?.id && !byId.has(sp.id)) byId.set(sp.id, sp); });
  const byLabel = new Map();
  [...byId.values()].forEach((sp) => {
    const key = `${sp.projectId || sp.projectKey || ""}|${normName(sp.name)}|${sp.state || ""}`;
    const prev = byLabel.get(key);
    if (!prev || sp.id === currentId) byLabel.set(key, sp);
  });
  return [...byLabel.values()].sort(compareSprints);
}
function sprintOptionsForProject(sprints, project, issues = [], { currentId = null, includeCompleted = false } = {}) {
  const scoped = (sprints || []).filter((sp) => {
    if (!includeCompleted && sp.state === "completed" && sp.id !== currentId) return false;
    if (!project) return true;
    if (sp.projectId || sp.projectKey) return sprintInProject(sp, project, issues);
    return true; // legacy unscoped sprint: only option for a single-project workspace
  });
  return dedupeSprints(scoped, currentId);
}
const sprintOptionLabel = (sp, showProject = false) =>
  `${showProject && sp.projectKey ? `${sp.projectKey} · ` : ""}${sp.name} · ${sp.state === "active" ? "Active" : sp.state === "completed" ? "Completed" : "Upcoming"}`;

// Capacity = average points done across the last 3 completed sprints.
function velocityFor(sprints, issues) {
  // One definition everywhere (Backlog, Sprints, Reports, portfolio):
  // avg done points of the last 3 completed sprints *in this scope*,
  // chronologically sorted, deduped, and ignoring sprints with no issues
  // in scope (another project's sprint must not drag capacity to ~40).
  const completed = dedupeSprints(sprints.filter((sp) => sp.state === "completed"))
    .sort((a, b) => sprintDate(a) - sprintDate(b) || sprintNum(a) - sprintNum(b));
  const samples = completed.map((sp) => {
    const list = issues.filter((i) => i.sprintId === sp.id);
    return { sprint: sp, committed: sumPts(list), done: sumPts(list.filter((i) => i.status === "done")) };
  }).filter((x) => x.committed > 0).slice(-3);
  return {
    samples,
    completedCount: completed.length,
    avg: samples.length ? Math.round(samples.reduce((a, x) => a + x.done, 0) / samples.length) : null,
  };
}
function nextSprintName(sprints) {
  const nums = (sprints || []).map((sp) => {
    const m = String(sp.name || "").match(/(\d+)\s*$/);
    return m ? Number(m[1]) : 0;
  });
  return `Sprint ${Math.max(0, ...nums) + 1}`;
}
function projectHealth(proj, issues, sprints) {
  const list = issues.filter((i) => issueInProject(i, proj));
  const open = list.filter((i) => i.status !== "done");
  const done = list.filter((i) => i.status === "done");
  const blocked = open.filter((i) => i.blocked).length;
  const highAll = open.filter((i) => i.priority === "urgent" || i.priority === "high").length;
  const active = sprints.find((sp) => sp.state === "active" && sprintInProject(sp, proj, issues)) || null;
  const activeList = active ? list.filter((i) => i.sprintId === active.id) : [];
  const vel = velocityFor(sprints.filter((sp) => sprintInProject(sp, proj, issues)), issues);
  const activePts = sumPts(activeList);
  const activeDonePts = sumPts(activeList.filter((i) => i.status === "done"));
  const sprintPct = activePts ? Math.round(activeDonePts / activePts * 100) : 0;
  // Health judges the active sprint, not backlog priority volume.
  const high = activeList.filter((i) => i.status !== "done" && (i.priority === "urgent" || i.priority === "high")).length;
  const label = !active ? "No active sprint"
    : blocked >= 2 || sprintPct < 40 ? "At risk"
    : blocked === 1 || sprintPct < 50 || high >= 6 ? "Watch"
    : "On track";
  return { list, open, done, blocked, high, active, activeList, vel, label, sprintPct,
    backlog: list.filter((i) => !i.sprintId && i.status !== "done"),
    pct: active ? sprintPct : (list.length ? Math.round(done.length / list.length * 100) : 0) };
}
function burndownData(issues, sprintId, todayIdx = 6, length = 11) {
  const sprintIssues = issues.filter((i) => (Array.isArray(sprintId)?sprintId:[sprintId]).includes(i.sprintId));
  const total = sprintIssues.reduce((a, i) => a + i.points, 0);
  const last = Math.max(1, length - 1);
  return Array.from({ length }, (_, day) => {
    const done = sprintIssues.filter((i) => i.completedDay !== null && i.completedDay <= day).reduce((a, i) => a + i.points, 0);
    return {
      day: `D${day + 1}`,
      remaining: day <= todayIdx ? total - done : null,
      ideal: Math.round(total * (last - day) / last)
    };
  });
}

/* ---- Apex signature: peak / altitude motif, skeleton, micro-interactions.
   Violet pill system stays; motion is reduced-motion safe. ---- */
function ApexStyles() {
  return <style>{`
    @keyframes apex-shimmer{0%{background-position:-400px 0}100%{background-position:400px 0}}
    @keyframes apex-rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
    .apex-rise{animation:apex-rise .45s cubic-bezier(.22,.8,.32,1) both}
    .apex-lift{transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
    .apex-lift:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--accent) 45%,transparent);box-shadow:0 14px 30px -18px color-mix(in srgb,var(--accent) 55%,transparent)}
    .apex-row{transition:background .15s ease,opacity .15s ease}
    .apex-draggable{cursor:grab}
    .apex-draggable:active{cursor:grabbing}
    .apex-dragging{opacity:.45}
    .apex-grip{cursor:grab;color:var(--dim);user-select:none;line-height:1}
    .apex-drop-hint{border-color:var(--accent)!important;color:var(--accent)!important;background:color-mix(in srgb,var(--accent) 8%,transparent)}
    .apex-row:hover{background:color-mix(in srgb,var(--accent) 6%,transparent)}
    .apex-tab{transition:background .18s ease,color .18s ease,transform .18s ease}
    .apex-tab:active{transform:scale(.97)}
    .apex-skel{border-radius:10px;background:linear-gradient(90deg,var(--border) 25%,color-mix(in srgb,var(--accent) 14%,var(--surface-solid)) 50%,var(--border) 75%);background-size:800px 100%;animation:apex-shimmer 1.4s linear infinite}
    .apex-dial-arc{transition:stroke-dashoffset .6s cubic-bezier(.22,.8,.32,1)}
    @media (prefers-reduced-motion: reduce){
      .apex-rise,.apex-skel{animation:none}
      .apex-lift,.apex-row,.apex-tab,.apex-dial-arc{transition:none}
      .apex-lift:hover{transform:none}
    }
  `}</style>;
}
// Progress as altitude: a marker climbs the Apex peak as work completes.
function PeakMeter({ pct = 0, label }) {
  const t = Math.max(0, Math.min(100, pct)) / 100;
  const x = 4 + t * 24, y = 31 - t * 26; // up the left slope, summit at 100%
  return <span className="inline-flex items-center gap-2 min-w-0" role="img" aria-label={label || `${pct}% complete`}>
    <svg width="56" height="34" viewBox="0 0 56 34" aria-hidden="true" className="shrink-0">
      <path d="M4 31 L28 5 L40 20 L46 14 L53 31 Z" fill="color-mix(in srgb, var(--accent) 12%, transparent)" stroke="var(--border)" strokeLinejoin="round" />
      <path d={`M4 31 L${x} ${y}`} stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx={x} cy={y} r="3" fill="var(--accent)" stroke="var(--surface-solid)" strokeWidth="1.4" />
      <circle cx="28" cy="5" r="1.8" fill="var(--accent)" opacity=".55" />
    </svg>
    <span className="mono text-xs font-semibold" style={{ color: "var(--accent)" }}>{pct}%</span>
  </span>;
}
// Capacity dial: planned points against velocity capacity (semicircle).
function CapacityDial({ planned, capacity }) {
  const ratio = capacity ? planned / capacity : 0;
  const over = capacity !== null && planned > capacity;
  const arc = 94.25; // semicircle arc length, pi * r (r=30)
  const filled = Math.min(1, ratio) * arc;
  return <span className="inline-flex items-center gap-2.5 min-w-0" role="img"
    aria-label={capacity === null ? `${planned} points planned, capacity unknown yet` : `${planned} of ${capacity} capacity points planned${over ? ", over capacity" : ""}`}>
    <svg width="72" height="44" viewBox="0 0 72 44" aria-hidden="true" className="shrink-0">
      <path d="M6 40 A30 30 0 0 1 66 40" fill="none" stroke="var(--border)" strokeWidth="6" strokeLinecap="round" />
      <path className="apex-dial-arc" d="M6 40 A30 30 0 0 1 66 40" fill="none"
        stroke={over ? "var(--warn)" : "var(--accent)"} strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${arc}`} strokeDashoffset={arc - filled} />
      <text x="36" y="38" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text)">{planned}</text>
    </svg>
    <span className="text-xs leading-snug" style={{ color: over ? "var(--warn)" : "var(--dim)" }}>
      {capacity === null ? <>pts planned<br />capacity unknown yet</>
        : <>{over ? "over" : "of"} {capacity} pts capacity{over ? " — trim or split" : ""}</>}
    </span>
  </span>;
}
// Health constellation: up to 14 issues as stars along the peak slope,
// coloured by status. Deterministic, decorative (stats are in text too).
function Constellation({ issues }) {
  const sample = issues.slice(0, 14);
  const color = { done: "var(--ok)", inprogress: "var(--accent)", inreview: "var(--warn)", todo: "var(--dim)" };
  return <svg viewBox="0 0 120 36" className="w-full h-9" aria-hidden="true" preserveAspectRatio="none">
    <path d="M2 34 L60 4 L88 24 L100 15 L118 34" fill="none" stroke="var(--border)" strokeWidth="1" />
    {sample.map((i, idx) => {
      const t = sample.length > 1 ? idx / (sample.length - 1) : 0.5;
      const x = 6 + t * 108;
      const y = 30 - Math.sin(t * Math.PI) * 20 - ((idx * 37) % 7);
      return <circle key={i.id} cx={x} cy={Math.max(4, y)} r={i.priority === "urgent" ? 3 : 2.2}
        fill={color[i.status] || "var(--dim)"} opacity={i.status === "todo" ? 0.55 : 0.95} />;
    })}
  </svg>;
}
function EmptyState({ title, body, action }) {
  return <div className="glass p-6 text-center apex-rise">
    <div className="flex justify-center opacity-70"><ApexMark size={36} /></div>
    <h2 className="font-semibold mt-3">{title}</h2>
    <p className="text-sm mt-1 max-w-md mx-auto" style={{ color: "var(--dim)" }}>{body}</p>
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>;
}
function ChartSkeleton({ label = "Loading chart…" }) {
  return <div className="h-full min-h-40 flex flex-col justify-end gap-2 p-1" role="status" aria-label={label}>
    <div className="flex items-end gap-2 flex-1" aria-hidden="true">
      {[38, 62, 48, 78, 58, 88, 70].map((h, i) =>
        <div key={i} className="apex-skel flex-1" style={{ height: `${h}%` }} />)}
    </div>
    <p className="text-xs text-center" style={{ color: "var(--dim)" }}>{label}</p>
  </div>;
}

/* ---- Code-split chart: recharts is dynamically imported on first mount.
   kind: line | bar | area ; series: [{key,name,color,dashed,stack,type,
   onClick,cellColors}] ; combo bar+line via series type:"line". ---- */
function Chart({ kind = "line", data, series, xKey = "day", xLabel, yLabel = "Points / issues", layout }) {
  const [R, setR] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    import("recharts").then((m) => { if (live) setR(m); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  if (failed) return <p className="text-sm p-4" style={{ color: "var(--dim)" }}>Chart could not load. The numbers in the text above still hold.</p>;
  if (!R) return <ChartSkeleton />;
  const { ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, Legend, Label, Line, Bar, Area, Cell } = R;
  const Root = kind === "area" ? R.AreaChart
    : series.some((s) => s.type === "line") && kind === "bar" ? R.ComposedChart
    : kind === "bar" ? R.BarChart : R.LineChart;
  const vertical = layout === "vertical";
  return <ResponsiveContainer width="100%" height="100%">
    <Root data={data} layout={layout} margin={{ top: 6, right: 14, bottom: 24, left: 6 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
      {vertical
        ? <><XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false}><Label value={xLabel} position="insideBottom" offset={-14} fontSize={12} /></XAxis>
            <YAxis type="category" dataKey={xKey} tick={{ fontSize: 12 }} width={72}><Label value={yLabel} angle={-90} position="insideLeft" fontSize={12} /></YAxis></>
        : <><XAxis dataKey={xKey} tick={{ fontSize: 12 }} interval="preserveStartEnd"><Label value={xLabel} position="insideBottom" offset={-14} fontSize={12} /></XAxis>
            <YAxis tick={{ fontSize: 12 }} width={52} allowDecimals={false}><Label value={yLabel} angle={-90} position="insideLeft" fontSize={12} /></YAxis></>}
      <Tooltip /><Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 12, paddingBottom: 8 }} />
      {series.map((s) => {
        if (kind === "area" || s.type === "area") return <Area key={s.key} isAnimationActive={false} type="monotone"
          dataKey={s.key} name={s.name} stackId={s.stack ? "1" : undefined}
          stroke={s.color} fill={s.color} fillOpacity={0.6} strokeWidth={2} />;
        if (s.type === "line" || kind === "line") return <Line key={s.key} isAnimationActive={false} type="monotone"
          dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.5}
          strokeDasharray={s.dashed ? "4 4" : undefined} connectNulls={false} dot={s.dashed ? false : { r: 3 }} />;
        return <Bar key={s.key} isAnimationActive={false} dataKey={s.key} name={s.name}
          fill={s.color} fillOpacity={s.fillOpacity ?? 1} radius={vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]}
          onClick={s.onClick ? (d) => s.onClick(d?.payload ?? d) : undefined}
          style={s.onClick ? { cursor: "pointer" } : undefined}>
          {s.cellColors && data.map((row, i) => <Cell key={i} fill={s.cellColors(row)} />)}
        </Bar>;
      })}
    </Root>
  </ResponsiveContainer>;
}

/* ---- Portfolio: All projects = summary + project cards, never one
   giant board. Selecting a card opens that project in the same view. ---- */
function Portfolio({ projects, issues, sprints, view, onSelect, go }) {
  const viewLabel = { board: "Board", backlog: "Backlog", sprints: "Sprints" }[view] || "Board";
  const open = issues.filter((i) => i.status !== "done");
  const stats = [
    { label: "Projects", value: String(projects.length) },
    { label: "Open issues", value: String(open.length) },
    { label: "Blocked", value: String(open.filter((i) => i.blocked).length) },
    { label: "Backlog points", value: String(sumPts(issues.filter((i) => !i.sprintId && i.status !== "done"))) },
  ];
  return <div className="apex-rise">
    <ApexStyles />
    <div className="flex flex-wrap items-end gap-3">
      <div className="mr-auto min-w-0">
        <p className="mono text-xs" style={{ color: "var(--accent)" }}>ALL PROJECTS · PORTFOLIO</p>
        <h1 className="text-2xl font-semibold tracking-tight mt-0.5">Every peak, one view</h1>
        <p className="text-sm mt-1 max-w-xl" style={{ color: "var(--dim)" }}>
          All projects is a portfolio summary, not one giant {viewLabel.toLowerCase()}.
          Pick a project to open its {viewLabel.toLowerCase()} — client guests can follow
          their own project without seeing the rest.
        </p>
      </div>
      <button type="button" className="btn btn-sm" onClick={() => go("dashboard")}>Portfolio dashboard</button>
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
      {stats.map((m) => <div key={m.label} className="glass p-4">
        <p className="text-xs font-medium" style={{ color: "var(--dim)" }}>{m.label}</p>
        <p className="text-3xl font-semibold tracking-tight mt-1">{m.value}</p>
      </div>)}
    </div>
    {projects.length === 0
      ? <div className="mt-4"><EmptyState title="No projects yet"
          body="Projects appear here once issues carry a project key. Create an issue to start the first climb." /></div>
      : <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
        {projects.map((proj, idx) => {
          const h = projectHealth(proj, issues, sprints);
          const sprintPct = h.activeList.length
            ? Math.round(sumPts(h.activeList.filter((i) => i.status === "done")) / Math.max(1, sumPts(h.activeList)) * 100) : 0;
          return <article key={proj.id} className="glass p-4 apex-lift apex-rise min-w-0" style={{ animationDelay: `${idx * 60}ms` }}>
            <div className="flex items-center gap-2 min-w-0">
              <span className="mono text-xs pill shrink-0" style={{ color: "var(--accent)", borderColor: "color-mix(in srgb, var(--accent) 40%, transparent)" }}>{proj.key}</span>
              <h2 className="font-semibold truncate">{proj.name}</h2>
              <span className="pill text-xs ml-auto shrink-0" style={{ color: (h.label.startsWith("At risk") || h.label === "Watch") ? "var(--warn)" : h.label === "On track" ? "var(--ok)" : "var(--dim)" }}>{h.label}</span>
            </div>
            <div className="mt-2"><Constellation issues={h.list} /></div>
            <div className="flex items-center justify-between gap-2 mt-1">
              <p className="text-xs min-w-0 truncate" style={{ color: "var(--dim)" }}>
                {h.active ? `${h.active.name} · ${h.active.goal || ""}` : "No active sprint"}
              </p>
              <PeakMeter pct={h.active ? sprintPct : h.pct} label={`${proj.name} ${h.active ? "sprint" : "overall"} progress`} />
            </div>
            <p className="text-xs mt-2" style={{ color: "var(--dim)" }}>
              {h.open.length} open · {h.done.length} done · {h.backlog.length} in backlog
              {h.blocked ? ` · ${h.blocked} blocked` : ""}
              {h.vel.avg !== null ? ` · velocity ≈${h.vel.avg} pts` : ""}
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => onSelect(proj.id)}
                aria-label={`Open ${proj.name} ${viewLabel}`}>Open {viewLabel}</button>
              <button type="button" className="btn btn-sm" onClick={() => { onSelect(proj.id); go("reports"); }}
                aria-label={`Open ${proj.name} reports`}>Reports</button>
            </div>
          </article>;
        })}
      </div>}
  </div>;
}

function Dashboard({ state, issues, activeSprint, drill, openIssue, go, onProject, portfolio }) {
  const sprintIssues = issues.filter((i) => (activeSprint?.ids || [activeSprint?.id]).includes(i.sprintId));
  const totalPts = sprintIssues.reduce((a, i) => a + i.points, 0);
  const donePts = sprintIssues.filter((i) => i.status === "done").reduce((a, i) => a + i.points, 0);
  const open = issues.filter((i) => i.status !== "done");
  const urgent = open.filter((i) => i.priority === "high");
  const backlog = issues.filter((i) => !i.sprintId && i.status !== "done");
  const pct = totalPts ? Math.round(donePts / totalPts * 100) : 0;
  const metrics = [
    { label: portfolio ? "Active sprints progress" : "Sprint progress", value: `${pct}%`,
      sub: `${donePts} of ${totalPts} points done${state.mode === "synced" || portfolio ? "" : " · day 6 of 10"}`,
      onClick: () => drill({ sprintId: activeSprint?.id, sprintIds: activeSprint?.ids }) },
    { label: "In progress", value: String(issues.filter((i) => i.status === "inprogress").length),
      sub: "issues being worked now", onClick: () => drill({ status: "inprogress" }) },
    { label: "High priority open", value: String(urgent.length),
      sub: "high priority, not done", onClick: () => drill({ priority: "high" }) },
    { label: "Backlog", value: String(backlog.length),
      sub: `${backlog.reduce((a, i) => a + i.points, 0)} points unplanned`,
      onClick: () => portfolio ? go("backlog") : go("backlog") },
  ];
  const workload = peopleOptions(state, open.map(i=>i.assignee)).map((name) => ({
    name,
    open: open.filter((i) => i.assignee === name).length,
    points: open.filter((i) => i.assignee === name).reduce((a, i) => a + i.points, 0)
  })).filter((w) => w.open > 0);
  const maxPts = Math.max(1, ...workload.map((w) => w.points));
  const projects = state.projects || [];
  const pIssues = state.portfolioIssues || issues;
  const pSprints = state.portfolioSprints || state.sprints || [];
  return <div className="apex-rise">
      <ApexStyles />
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto min-w-0">
          <p className="mono text-xs" style={{ color: "var(--accent)" }}>{portfolio ? "ALL PROJECTS · PORTFOLIO" : "DASHBOARD"}</p>
          <h1 className="text-2xl font-semibold tracking-tight mt-0.5">{portfolio ? "Portfolio dashboard" : "Dashboard"}</h1>
          <p className="text-sm mt-1 max-w-xl" style={{ color: "var(--dim)" }}>
            {portfolio
              ? "Health, velocity and altitude across every client project. Select one to open its board."
              : `${activeSprint ? `${activeSprint.name} — ${activeSprint.goal}` : "No active sprint. Start one from Sprints."} Every number is counted from the same issues on the board; click to drill in.`}
          </p>
        </div>
        <PeakMeter pct={pct} label={`Sprint altitude ${pct}%`} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        {metrics.map((m) => <button key={m.label} type="button" onClick={m.onClick}
    aria-label={`${m.label}: ${m.value}. ${m.sub}. View issues`}
    className="glass p-4 text-left card-issue apex-lift min-w-0">
            <p className="text-xs font-medium" style={{ color: "var(--dim)" }}>{m.label}</p>
            <p className="text-3xl font-semibold tracking-tight mt-1">{m.value}</p>
            <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>{m.sub}</p>
          </button>)}
      </div>

      {projects.length > 0 && (portfolio || projects.length > 1) &&
        <section className="mt-4" aria-label="Projects">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">{portfolio ? "Project constellation" : "Projects"}</h2>
            <span className="text-xs" style={{ color: "var(--dim)" }}>Stars are issues along the climb — green done, violet in progress, amber in review.</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-2">
            {projects.map((proj, idx) => {
              const h = projectHealth(proj, pIssues, pSprints);
              const selected = state.selectedProjectId === proj.id;
              return <button key={proj.id} type="button" onClick={() => onProject?.(proj.id)}
                aria-label={`Open project ${proj.name} board`}
                className="glass p-4 text-left card-issue apex-lift apex-rise min-w-0"
                style={{ animationDelay: `${idx * 60}ms`, outline: selected ? "2px solid color-mix(in srgb, var(--accent) 55%, transparent)" : undefined }}>
                <span className="flex items-center gap-2 min-w-0">
                  <span className="mono text-xs pill shrink-0" style={{ color: "var(--accent)" }}>{proj.key}</span>
                  <span className="font-semibold truncate">{proj.name}</span>
                  <span className="pill text-xs ml-auto shrink-0" style={{ color: (h.label.startsWith("At risk") || h.label === "Watch") ? "var(--warn)" : h.label === "On track" ? "var(--ok)" : "var(--dim)" }}>{h.label}</span>
                </span>
                <span className="block mt-2"><Constellation issues={h.list} /></span>
                <span className="flex items-center justify-between gap-2 mt-1">
                  <span className="text-xs truncate" style={{ color: "var(--dim)" }}>
                    {h.active ? h.active.name : "No active sprint"} · {h.open.length} open · {h.backlog.length} backlog
                    {h.vel.avg !== null ? ` · ≈${h.vel.avg} pts/sprint` : ""}
                  </span>
                  <PeakMeter pct={h.pct} label={`${proj.name} overall progress`} />
                </span>
              </button>;
            })}
          </div>
        </section>}

      <div className="grid lg:grid-cols-2 gap-3 mt-3">
        <section className="glass p-4 min-w-0" aria-label="Sprint burndown preview">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Burndown{portfolio ? " — all active sprints" : ""}</h2>
            <button type="button" className="btn btn-sm btn-ghost shrink-0" onClick={() => go("reports")}>Full reports</button>
          </div>
          <div className="h-44 mt-2 min-w-0">
            <Chart kind="line" data={(() => { const w = sprintWindow(activeSprint); const t = state.todayIdx ?? 6;
              const mapped = issues.map((i) => ({ ...i, completedDay: i.completedDay === null || i.completedDay === undefined ? null
                : w ? Math.max(0, Math.min(w.today, w.today - (t - i.completedDay))) : i.completedDay }));
              return burndownData(mapped, activeSprint?.ids || activeSprint?.id, w ? w.today : t, w ? w.length : 11); })()}
              xLabel="Sprint day" yLabel="Remaining points"
              series={[
                { key: "remaining", name: "Remaining points", color: "var(--accent)" },
                { key: "ideal", name: "Ideal", color: "#9aa1b1", dashed: true },
              ]} />
          </div>
          <button type="button" className="btn btn-sm mt-2"
            onClick={() => drill({ sprintId: activeSprint?.id, sprintIds: activeSprint?.ids })}>
            See the issues behind this chart
          </button>
        </section>

        <section className="glass p-4 min-w-0" aria-label="Workload by person">
          <h2 className="font-semibold">Open work by person</h2>
          <div className="mt-3 space-y-3">
            {workload.map((w) => <button key={w.name} type="button" className="w-full text-left apex-row rounded-lg px-1 py-0.5"
              aria-label={`${w.name}: ${w.open} open issues, ${w.points} points. View issues`}
              onClick={() => drill({ assignee: w.name })}>
                <span className="flex justify-between gap-2 text-sm">
                  <span className="font-medium truncate">{w.name}</span>
                  <span className="mono text-xs shrink-0" style={{ color: "var(--dim)" }}>{issueLabel(w.open)} · {ptsLabel(w.points)}</span>
                </span>
                <span className="block h-2 rounded-full mt-1" style={{ background: "var(--border)" }}>
                  <span className="block h-2 rounded-full" style={{ width: `${w.points / maxPts * 100}%`, background: "var(--accent)", transition: "width .5s ease" }} />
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
          {state.activity.length === 0 && <li style={{ color: "var(--dim)" }}>Nothing yet — moves on the board will land here.</li>}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          {sprintIssues.filter((i) => i.priority === "urgent" && i.status !== "done").map((i) =>
            <button key={i.id} type="button" className="btn btn-sm" onClick={() => openIssue(i.id)}>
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
        <span className="card-meta mono text-[11px] mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5" style={{ color: "var(--dim)" }}>
          <span>{issue.key}</span>
          <span aria-hidden>·</span><span>{issue.points ? ptsLabel(issue.points) : "Unestimated"}</span>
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
        <button type="button" className="btn btn-sm" onClick={onStandup}>Standup</button>
        <div className="segmented" role="group" aria-label="Swimlanes">
          <span className="segmented-label" aria-hidden="true">Swimlanes</span>
          {[["off","None"],["assignee","Assignee"],["epic","Epic"],["priority","Priority"]].map(([value,label]) => (
            <button key={value} type="button" aria-pressed={swim === value}
              className={`segmented-btn ${swim === value ? "active" : ""}`}
              title={`Swimlanes: ${label}`} onClick={() => setSwim(value)}>{label}</button>
          ))}
        </div>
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
              {peopleOptions(state).map((name) => <option key={name} value={name}>{name}</option>)}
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
          {swim!=="off"&&<button type="button" className="w-full flex items-center gap-2.5 text-left px-1 py-1.5 mb-2" aria-expanded={!isCollapsed} onClick={()=>setCollapsed(c=>({...c,[lane.id]:!c[lane.id]}))}><span aria-hidden>{isCollapsed?"▸":"▾"}</span><span className="font-semibold text-sm">{lane.label}</span><span className="mono text-xs ml-auto shrink-0 pill" style={{color:"var(--dim)"}}>{issueLabel(lane.issues.length)} · {ptsLabel(lane.issues.reduce((a,i)=>a+i.points,0))}</span></button>}
          {!isCollapsed&&<div className="board-grid grid gap-3 items-start overflow-x-auto pb-2" style={{"--cols":columns.length,gridTemplateColumns:`repeat(${columns.length},minmax(210px,1fr))`}}>
            {columns.map((col)=>{const colIssues=lane.issues.filter(i=>i.status===col.id).sort((a,b)=>a.order-b.order);const limit=state.wip[col.id]??99;const over=swim==="off"&&colIssues.length>limit;const dropKey=`${lane.id}:${col.id}`;return <section key={col.id} aria-label={`${col.label} column${swim!=="off"?` in ${lane.label}`:""}`} className={`glass p-3 board-column ${overCol===dropKey?"col-over":""}`} onDragOver={(e)=>{e.preventDefault();setOverCol(dropKey);}} onDragLeave={()=>setOverCol(null)} onDrop={(e)=>{e.preventDefault();setOverCol(null);const id=e.dataTransfer.getData("text/issue-id");const issue=issues.find(i=>i.id===id);if(issue&&issue.status!==col.id){patchIssue(id,{status:col.id},`${issue.key} moved to ${col.label}`);if(swim==="off"&&colIssues.length+1>limit)setToast(`${col.label} is over its WIP limit of ${limit}. Finish before starting more.`);}}}>
              <header className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 pb-2.5 min-h-8"><h2 className="text-sm font-semibold truncate">{col.label}</h2><span className="mono text-xs shrink-0" style={{color:over?"var(--warn)":"var(--dim)"}}>{colIssues.length}{swim==="off"&&limit<99?` / ${limit}`:""}</span>{over&&<span className="pill text-xs font-semibold shrink-0" style={{color:"var(--warn)"}}>over WIP</span>}<span className="mono text-xs ml-auto shrink-0" style={{color:"var(--dim)"}}>{ptsLabel(colIssues.reduce((a,i)=>a+i.points,0))}</span></header>
              <div className="space-y-2">{colIssues.map(i=><IssueCard key={i.id} issue={i} canEdit={canEdit} openIssue={openIssue} patchIssue={patchIssue} columns={columns}/>)}
              {colIssues.length===0&&<p className="text-xs px-1 py-3" style={{color:"var(--dim)"}}>Nothing here{activeFilters?" with these filters":""}.</p>}</div>
            </section>;})}
          </div>}
        </section>;})}
        {lanes.length===0&&<p className="glass p-4 text-sm" style={{color:"var(--dim)"}}>No issues match these filters.</p>}
      </div>
      <p className="text-xs mt-3" style={{ color: "var(--dim)" }}>
        <span className="inline-flex items-center gap-1.5 flex-wrap"><span>Drag cards between columns, or use the ··· menu on a card to move it. Press</span><kbd>C</kbd><span>to create.</span></span>
      </p>
    </div>;
}

function Backlog({ state, issues, canEdit, update, patchIssue, openIssue, setToast, sprintApi }) {
  const [selected, setSelected] = useState([]);
  const [query, setQuery] = useState("");
  const [groupBy, setGroupBy] = useState("order");
  const [visible, setVisible] = useState(50);
  const [sprintName, setSprintName] = useState("");
  const [sprintGoal, setSprintGoal] = useState("");
  const [dropSprint, setDropSprint] = useState(null);
  const [dragId, setDragId] = useState(null);
  const [overBacklog, setOverBacklog] = useState(false);
  const backlogAll = issues.filter((i) => !i.sprintId).sort((a, b) => a.order - b.order || keyNum(a) - keyNum(b));
  const q = query.trim().toLowerCase();
  const backlog = backlogAll.filter((i) => !q ||
    `${i.key} ${i.title} ${i.assignee || ""} ${i.epic || ""} ${i.category || ""}`.toLowerCase().includes(q));
  const groupKey = (i) => groupBy === "epic" ? (i.epic || i.category || "No epic")
    : groupBy === "priority" ? i.priority : null;
  const ordered = groupBy === "order" ? backlog
    : [...backlog].sort((a, b) => groupBy === "priority"
        ? (PRI_RANK[a.priority] ?? 9) - (PRI_RANK[b.priority] ?? 9) || a.order - b.order || keyNum(a) - keyNum(b)
        : String(groupKey(a)).localeCompare(String(groupKey(b))) || a.order - b.order || keyNum(a) - keyNum(b));
  const shown = ordered.slice(0, visible);
  // Planning stack: active + planned (upcoming) sprints above the backlog.
  const backlogProject = (state.projects || []).find((p) => p.id === state.selectedProjectId) || null;
  const stack = sprintOptionsForProject(
    state.sprints.filter((sp) => sp.workspaceId === state.workspaceId), backlogProject, issues);
  const vel = velocityFor(
    sprintOptionsForProject(state.sprints.filter((sp) => sp.workspaceId === state.workspaceId),
      backlogProject, issues, { includeCompleted: true }), issues);
  const capacity = vel.avg;
  const toggle = (id) => setSelected((sel) => sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const reorder = (dragId, targetId) => {
    if (!canEdit || dragId === targetId) return;
    update((st) => {
      const list = st.issues.filter((i) => i.workspaceId === st.workspaceId && !i.sprintId).sort((a, b) => a.order - b.order);
      const from = list.findIndex((i) => i.id === dragId);
      const to = list.findIndex((i) => i.id === targetId);
      if (from < 0 || to < 0) return st;
      const [moved] = list.splice(from, 1);
      if (!moved) return st;
      list.splice(to, 0, moved);
      const orderById = new Map(list.map((i, idx) => [i.id, idx]));
      return { ...st, issues: st.issues.map((i) => orderById.has(i.id) ? { ...i, order: orderById.get(i.id) ?? i.order } : i) };
    });
  };
  const moveBy = (id, dir) => {
    const idx = backlogAll.findIndex((i) => i.id === id);
    const target = backlogAll[idx + dir];
    if (target) reorder(id, target.id);
  };
  const planInto = (ids, sprint) => {
    if (!canEdit || !sprint || ids.length === 0) return;
    ids.forEach((id) => patchIssue(id, { sprintId: sprint.id }));
    update((st) => ({ ...st, activity: [`Planned ${ids.length} issue(s) into ${sprint.name}`, ...st.activity] }));
    setToast(`${ids.length} issue(s) planned into ${sprint.name}.`);
    setSelected([]);
  };
  const bulk = (patch, label) => {
    if (!canEdit || selected.length === 0) return;
    selected.forEach((id) => patchIssue(id, patch));
    update((st) => ({ ...st, activity: [`Bulk edit: ${issueLabel(selected.length)} ${label}`, ...st.activity] }));
    setToast(`${selected.length} issue(s) ${label}.`);
    setSelected([]);
  };
  const createSprint = async (e) => {
    e.preventDefault();
    const name = sprintName.trim() || nextSprintName(state.sprints.filter((sp) => sp.workspaceId === state.workspaceId));
    const projectId = state.selectedProjectId && state.selectedProjectId !== "all" ? state.selectedProjectId : state.projects?.[0]?.id;
    let sprint = { id: `sp-${uid()}`, name, goal: sprintGoal.trim() || "No goal set", workspaceId: state.workspaceId, projectId, projectKey: state.selectedProjectKey || state.projects?.[0]?.key, state: "planned", startLabel: "unscheduled", endLabel: "" };
    if (sprintApi) { try { sprint = await sprintApi.create(name, sprint.goal, projectId); } catch { setToast("Could not create sprint on server."); return; } }
    update((st) => ({ ...st, sprints: [...st.sprints, sprint] }));
    setSprintName(""); setSprintGoal("");
    setToast(`Sprint “${name}” created — drag backlog work into it below.`);
  };
  let lastGroup = null;
  return <div className="apex-rise">
      <ApexStyles />
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto min-w-0">
          <p className="mono text-xs" style={{ color: "var(--accent)" }}>BACKLOG · PLANNING</p>
          <h1 className="text-2xl font-semibold tracking-tight mt-0.5">Plan the next climb</h1>
          <p className="text-sm mt-1 max-w-xl" style={{ color: "var(--dim)" }}>
            Planned sprints sit above the backlog. Drag work up into a sprint,
            or select issues and plan them in bulk.{" "}
            {issueLabel(backlogAll.length)} · {sumPts(backlogAll)} estimated points · {backlogAll.filter((i) => !i.points).length} unestimated waiting.
          </p>
        </div>
        <div className="glass px-3 py-2">
          <p className="text-[11px] font-medium" style={{ color: "var(--dim)" }}>
            Capacity{vel.samples.length ? ` · avg done, last ${vel.samples.length} completed` : ""}
          </p>
          <p className="text-lg font-semibold leading-tight">
            {capacity === null ? "—" : `≈${capacity} pts`}
            <span className="text-xs font-normal ml-1.5" style={{ color: "var(--dim)" }}>
              {capacity === null ? "no completed sprints yet — plan small" : "per sprint"}
            </span>
          </p>
        </div>
      </div>

      <form className="glass p-4 mt-4 flex flex-wrap gap-2 items-end" aria-label="Create sprint" onSubmit={createSprint}>
        <div className="w-full sm:w-auto">
          <h2 className="font-semibold">Create sprint</h2>
          <p className="text-xs" style={{ color: "var(--dim)" }}>Adds an upcoming sprint to the stack below.</p>
        </div>
        <label className="text-xs font-medium flex-1 min-w-[140px]">Sprint name
          <input aria-label="New sprint name" className="block mt-1 w-full" value={sprintName}
            onChange={(e) => setSprintName(e.target.value)} placeholder={nextSprintName(state.sprints.filter((sp) => sp.workspaceId === state.workspaceId))} disabled={!canEdit} />
        </label>
        <label className="text-xs font-medium flex-[2] min-w-[180px]">Goal
          <input aria-label="New sprint goal" className="block mt-1 w-full" value={sprintGoal}
            onChange={(e) => setSprintGoal(e.target.value)} placeholder="What does done look like?" disabled={!canEdit} />
        </label>
        <button type="submit" className="btn btn-primary w-full sm:w-auto justify-center" disabled={!canEdit}>
          <Plus size={14} /> Create sprint
        </button>
      </form>

      {/* Sprint stack on a journey rail */}
      <div className="mt-4 space-y-3 relative" aria-label="Planned sprints">
        {stack.length > 1 && <span aria-hidden="true" className="absolute left-[13px] top-3 bottom-3 w-px hidden sm:block"
          style={{ background: "linear-gradient(var(--accent), var(--border))", opacity: 0.5 }} />}
        {stack.map((sprint, idx) => {
          const list = issues.filter((i) => i.sprintId === sprint.id).sort((a, b) => a.order - b.order);
          const planned = sumPts(list);
          const donePts = sumPts(list.filter((i) => i.status === "done"));
          return <section key={sprint.id} aria-label={`${sprint.name}, ${sprint.state}`}
            className={`glass p-4 apex-rise sm:ml-8 relative ${dropSprint === sprint.id ? "col-over" : ""}`}
            style={{ animationDelay: `${idx * 60}ms` }}
            onDragOver={(e) => { e.preventDefault(); setDropSprint(sprint.id); }}
            onDragLeave={() => setDropSprint(null)}
            onDrop={(e) => {
              e.preventDefault(); setDropSprint(null);
              const id = e.dataTransfer.getData("text/issue-id");
              const issue = issues.find((i) => i.id === id);
              if (issue && issue.sprintId !== sprint.id) planInto([id], sprint);
            }}>
            <span aria-hidden="true" className="absolute -left-8 top-5 hidden sm:grid place-items-center w-[27px] h-[27px] rounded-full mono text-[10px] font-bold"
              style={{ background: sprint.state === "active" ? "var(--accent)" : "var(--surface-solid)",
                color: sprint.state === "active" ? "var(--on-accent)" : "var(--accent)",
                border: "1px solid color-mix(in srgb, var(--accent) 45%, transparent)" }}>
              {sprint.state === "active" ? "▲" : idx}
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="min-w-0 mr-auto">
                <h2 className="font-semibold truncate">{sprint.name}
                  <span className="pill text-xs ml-2 align-middle" style={{ color: sprint.state === "active" ? "var(--ok)" : "var(--accent)" }}>
                    {sprint.state === "active" ? "Active" : "Upcoming"}
                  </span>
                </h2>
                <p className="text-sm truncate" style={{ color: "var(--dim)" }}>
                  {sprint.goal}{sprint.startLabel ? ` · ${sprint.startLabel}${sprint.endLabel ? ` – ${sprint.endLabel}` : ""}` : ""}
                </p>
              </div>
              <CapacityDial planned={planned} capacity={capacity} />
              {selected.length > 0 && <button type="button" className="btn btn-sm btn-primary apex-create" disabled={!canEdit}
                onClick={() => planInto(selected, sprint)}>
                Plan {selected.length} selected here
              </button>}
            </div>
            {list.length > 0
              ? <ul className="mt-3 divide-y" style={{ borderColor: "var(--border)" }}>
                  {list.slice(0, 12).map((i) => <li key={i.id} draggable={canEdit}
                    onDragStart={(e) => { e.dataTransfer.setData("text/issue-id", i.id); e.dataTransfer.effectAllowed = "move"; setDragId(i.id); }}
                    onDragEnd={() => { setDragId(null); setDropSprint(null); setOverBacklog(false); }}
                    title={canEdit ? "Drag to another sprint or back to the backlog" : undefined}
                    className={`apex-row ${canEdit ? "apex-draggable" : ""} ${dragId === i.id ? "apex-dragging" : ""} flex items-center gap-2.5 py-2 px-1 rounded-md`}>
                    {canEdit && <span aria-hidden="true" className="apex-grip shrink-0">⠿</span>}
                    <span className="mono text-xs w-14 shrink-0" style={{ color: "var(--dim)" }}>{i.key}</span>
                    <button type="button" className="flex-1 text-left text-sm min-w-0" onClick={() => openIssue(i.id)}
                      aria-label={`Open ${i.key}: ${i.title}`}>
                      <span className="block truncate">{i.title}</span>
                    </button>
                    <span className="pill text-xs shrink-0 hidden sm:inline-flex">{statusLabel(i.status)}</span>
                    <span className="mono text-xs shrink-0" style={{ color: "var(--dim)" }}>{ptsLabel(i.points)}</span>
                    <button type="button" className="btn btn-sm btn-ghost shrink-0" disabled={!canEdit}
                      aria-label={`Move ${i.key} back to backlog`}
                      onClick={() => patchIssue(i.id, { sprintId: null }, `${i.key} returned to backlog`)}>
                      To backlog
                    </button>
                  </li>)}
                  {list.length > 12 && <li className="py-2 text-xs" style={{ color: "var(--dim)" }}>
                    +{list.length - 12} more in this sprint · {donePts}/{planned} pts done
                  </li>}
                </ul>
              : <p className={`text-sm mt-3 rounded-[10px] px-3 py-3 text-center ${dropSprint === sprint.id ? "apex-drop-hint" : ""}`} style={{ color: "var(--dim)", border: "1px dashed var(--border)" }}>
                  {dropSprint === sprint.id ? `Drop to plan into ${sprint.name}` : `Empty — drag backlog issues here${capacity !== null ? `, aiming near ${capacity} pts` : ""}.`}
                </p>}
          </section>;
        })}
        {stack.length === 0 && <EmptyState title="No sprints planned"
          body="Create your first sprint above, then drag backlog work into it. Capacity appears once a sprint completes." />}
      </div>

      {/* Backlog list */}
      <div className="flex flex-wrap items-center gap-2 mt-6">
        <h2 className="font-semibold mr-auto">Backlog
          <span className="text-sm font-normal ml-2" style={{ color: "var(--dim)" }}>
            {backlog.length} of {backlogAll.length} · {ptsLabel(sumPts(backlog))}
          </span>
        </h2>
        <input aria-label="Search backlog" value={query} onChange={(e) => { setQuery(e.target.value); setVisible(50); }}
          placeholder="Search title, key, epic…" className="!py-1.5 flex-1 min-w-[160px] sm:flex-none sm:w-56" />
        <label className="text-xs font-medium flex items-center gap-1.5">Group
          <select aria-label="Group backlog by" className="!py-1.5" value={groupBy}
            onChange={(e) => { setGroupBy(e.target.value); setVisible(50); }}>
            <option value="order">Priority order</option>
            <option value="epic">Epic</option>
            <option value="priority">Priority</option>
          </select>
        </label>
      </div>

      {selected.length > 0 && <div className="glass p-3 mt-3 flex flex-wrap gap-2 items-center apex-rise" aria-label="Bulk edit bar">
          <span className="text-sm font-semibold">{selected.length} selected · {ptsLabel(sumPts(backlogAll.filter((i) => selected.includes(i.id))))}</span>
          <select aria-label="Bulk plan into sprint" defaultValue="" disabled={!canEdit} className="max-w-full"
            onChange={(e) => { const sp = stack.find((x) => x.id === e.target.value); if (sp) planInto(selected, sp); }}>
            <option value="">Plan into sprint…</option>
            {stack.map((sp) => <option key={sp.id} value={sp.id}>{sprintOptionLabel(sp)}</option>)}
          </select>
          <select aria-label="Bulk assign to" defaultValue="" disabled={!canEdit}
            onChange={(e) => { if (e.target.value) bulk({ assignee: e.target.value }, `assigned to ${e.target.value}`); }}>
            <option value="">Assign to…</option>
            {peopleOptions(state).map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <select aria-label="Bulk set priority" defaultValue="" disabled={!canEdit}
            onChange={(e) => { if (e.target.value) bulk({ priority: e.target.value }, `set to ${e.target.value} priority`); }}>
            <option value="">Priority…</option>
            {PRIORITIES.map((pr) => <option key={pr} value={pr}>{pr}</option>)}
          </select>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSelected([])}>Clear selection</button>
        </div>}

      <div className={`glass mt-3 divide-y ${overBacklog ? "col-over" : ""}`} style={{ borderColor: "var(--border)" }}
        onDragOver={(e) => { e.preventDefault(); setOverBacklog(true); }}
        onDragLeave={() => setOverBacklog(false)}
        onDrop={(e) => {
          e.preventDefault(); setOverBacklog(false); setDragId(null);
          const id = e.dataTransfer.getData("text/issue-id");
          const issue = issues.find((i) => i.id === id);
          if (issue && issue.sprintId) patchIssue(id, { sprintId: null }, `${issue.key} returned to backlog`);
        }}>
        {shown.map((issue) => {
          const g = groupKey(issue);
          const header = g && g !== lastGroup ? g : null;
          lastGroup = g;
          const idx = backlogAll.findIndex((i) => i.id === issue.id);
          return <div key={issue.id}>
            {header && <p className="px-3 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--accent)" }}>
              {header} · {backlog.filter((i) => groupKey(i) === header).length}
            </p>}
            <div draggable={canEdit}
              onDragStart={(e) => { e.dataTransfer.setData("text/issue-id", issue.id); e.dataTransfer.effectAllowed = "move"; setDragId(issue.id); }}
              onDragEnd={() => { setDragId(null); setDropSprint(null); setOverBacklog(false); }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setDragId(null); const did = e.dataTransfer.getData("text/issue-id"); const dragged = issues.find((i) => i.id === did); if (dragged && dragged.sprintId) patchIssue(did, { sprintId: null }, `${dragged.key} returned to backlog`); else reorder(did, issue.id); }}
              title={canEdit ? "Drag to reprioritise, or up into a sprint to plan it" : undefined}
              className={`apex-row ${canEdit ? "apex-draggable" : ""} ${dragId === issue.id ? "apex-dragging" : ""} flex flex-wrap items-center gap-x-2.5 gap-y-1 px-3 py-2.5`}>
              {canEdit && <span aria-hidden="true" className="apex-grip shrink-0">⠿</span>}
              <input type="checkbox" aria-label={`Select ${issue.key}`} checked={selected.includes(issue.id)}
                onChange={() => toggle(issue.id)} className="w-4 h-4 shrink-0" />
              <span className="mono text-xs w-14 shrink-0" style={{ color: "var(--dim)" }}>{issue.key}</span>
              <button type="button" className="flex-1 text-left text-sm font-medium min-w-[150px]"
                onClick={() => openIssue(issue.id)} aria-label={`Open ${issue.key}: ${issue.title}`}>
                <span className="block truncate">{issue.title}</span>
                {(issue.epic || issue.assignee) && <span className="block text-xs font-normal truncate" style={{ color: "var(--dim)" }}>
                  {[issue.epic, issue.assignee].filter(Boolean).join(" · ")}
                </span>}
              </button>
              <span className="mono text-xs hidden sm:inline" style={{ color: priColor[issue.priority] }}>{issue.priority}</span>
              <span className="mono text-xs shrink-0" style={{ color: "var(--dim)" }}>{issue.points ? ptsLabel(issue.points) : "Unestimated"}</span>
              <button type="button" className="btn btn-sm btn-ghost !px-2 shrink-0" disabled={!canEdit || idx === 0}
                aria-label={`Move ${issue.key} up`} onClick={() => moveBy(issue.id, -1)}>↑</button>
              <button type="button" className="btn btn-sm btn-ghost !px-2 shrink-0" disabled={!canEdit || idx === backlogAll.length - 1}
                aria-label={`Move ${issue.key} down`} onClick={() => moveBy(issue.id, 1)}>↓</button>
              <select aria-label={`Plan ${issue.key} into sprint`} value="" disabled={!canEdit}
                className="!py-1 text-xs max-w-[130px] shrink-0"
                onChange={(e) => { const sp = stack.find((x) => x.id === e.target.value); if (sp) planInto([issue.id], sp); }}>
                <option value="">To sprint…</option>
                {stack.map((sp) => <option key={sp.id} value={sp.id}>{sprintOptionLabel(sp)}</option>)}
              </select>
            </div>
          </div>;
        })}
        {backlog.length === 0 && <p className="px-4 py-6 text-sm" style={{ color: "var(--dim)" }}>
            {q ? `Nothing matches “${query}”. Clear the search to see the full backlog.`
               : <>Backlog is empty — everything is planned. {"Create an issue with "}<kbd>C</kbd>{"."}</>}
          </p>}
      </div>
      {ordered.length > visible && <div className="flex justify-center mt-3">
        <button type="button" className="btn btn-sm" onClick={() => setVisible((v) => v + 50)}>
          Show more ({ordered.length - visible} remaining)
        </button>
      </div>}
      <p className="text-xs mt-3" style={{ color: "var(--dim)" }}>
        Drag rows to reprioritise, drag up into a sprint to plan, drag sprint work back down to unplan.
      </p>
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
            {peopleOptions(state).map((name) => <option key={name} value={name}>{name}</option>)}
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
            <span className="mono text-xs" style={{ color: "var(--dim)" }}>{ptsLabel(issue.points)}</span>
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

function Sprints({ state, issues, canEdit, update, openIssue, setToast, drill, sprintApi }) {
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const sprintProject = (state.projects || []).find((p) => p.id === state.selectedProjectId) || null;
  const sprints = sprintOptionsForProject(
    state.sprints.filter((sp) => sp.workspaceId === state.workspaceId),
    sprintProject, issues, { includeCompleted: true });
  const bucket = (sp) => sp.state === "active" ? "active"
    : sp.state === "completed" ? "completed" : "upcoming";
  const [tab, setTab] = useState(() =>
    sprints.some((sp) => bucket(sp) === "active") ? "active"
    : sprints.some((sp) => bucket(sp) === "upcoming") ? "upcoming" : "completed");
  const vel = velocityFor(sprints, issues);
  const tabs = [
    { id: "active", label: "Active" },
    { id: "upcoming", label: "Upcoming" },
    { id: "completed", label: "Completed" },
  ].map((t) => ({ ...t, count: sprints.filter((sp) => bucket(sp) === t.id).length }));
  const shown = sprints.filter((sp) => bucket(sp) === tab);
  return <div className="apex-rise">
      <ApexStyles />
      <p className="mono text-xs" style={{ color: "var(--accent)" }}>SPRINTS</p>
      <h1 className="text-2xl font-semibold tracking-tight mt-0.5">The journey so far</h1>
      <p className="text-sm mt-1 max-w-xl" style={{ color: "var(--dim)" }}>
        Plan, start and complete sprints. Completing one returns unfinished work to the backlog.
        {vel.avg !== null && <> Capacity ≈<strong>{vel.avg} pts</strong> (avg done, last {vel.samples.length} completed).</>}
      </p>

      {/* Sprint journey timeline */}
      {sprints.length > 0 && <div className="glass px-4 py-3 mt-4 overflow-x-auto" aria-label="Sprint journey">
        <div className="flex items-start" style={{ minWidth: Math.max(420, sprints.length * 84) }}>
          {sprints.map((sp, idx) => {
            const b = bucket(sp);
            return <div key={sp.id} className="flex-1 min-w-0 relative text-center px-1">
              {idx > 0 && <span aria-hidden="true" className="absolute top-[9px] right-1/2 w-full h-px"
                style={{ background: b === "upcoming" ? "var(--border)" : "color-mix(in srgb, var(--accent) 55%, transparent)" }} />}
              <button type="button" onClick={() => setTab(b)} aria-label={`Show ${b} sprints (${sp.name})`}
                className="relative z-10 mx-auto grid place-items-center w-6 h-6 rounded-full apex-tab" title={`${sp.name} · ${b}`}
                style={{ background: b === "active" ? "var(--accent)" : "var(--surface-solid)",
                  border: `2px solid ${b === "upcoming" ? "var(--border)" : "var(--accent)"}`,
                  color: b === "active" ? "var(--on-accent)" : "var(--accent)", fontSize: 10, fontWeight: 700 }}>
                {b === "completed" ? "✓" : b === "active" ? "▲" : String(sp.name).match(/(\d+)\s*$/)?.[1] || "○"}
              </button>
              <p className="text-[11px] font-medium mt-1.5 leading-tight" title={sp.name}>{sp.name}</p>
              <p className="text-[10px] capitalize" style={{ color: b === "active" ? "var(--accent)" : "var(--dim)" }}>{b}</p>
            </div>;
          })}
        </div>
      </div>}

      <form className="glass p-4 mt-3 flex flex-wrap gap-2 items-end" aria-label="Create sprint"
        onSubmit={async (e) => {
          e.preventDefault();
          const sprintName = name.trim() || nextSprintName(sprints);
          const projectId = state.selectedProjectId && state.selectedProjectId !== "all" ? state.selectedProjectId : state.projects?.[0]?.id;
          let sprint = { id: `sp-${uid()}`, name: sprintName, goal: goal.trim() || "No goal set", workspaceId: state.workspaceId, projectId, projectKey: state.selectedProjectKey || state.projects?.[0]?.key, state: "planned", startLabel: "unscheduled", endLabel: "" };
          if (sprintApi) { try { sprint = await sprintApi.create(sprint.name, sprint.goal, projectId); } catch { setToast("Could not create sprint on server."); return; } }
          update((st) => ({ ...st, sprints: [...st.sprints, sprint] }));
          setName(""); setGoal(""); setTab("upcoming");
          setToast(`Sprint “${sprintName}” created in Upcoming.`);
        }}>
        <label className="text-xs font-medium flex-1 min-w-[140px]">Sprint name
          <input aria-label="New sprint name" className="block mt-1 w-full" value={name}
            onChange={(e) => setName(e.target.value)} placeholder={nextSprintName(sprints)} disabled={!canEdit} />
        </label>
        <label className="text-xs font-medium flex-[2] min-w-[180px]">Goal
          <input aria-label="New sprint goal" className="block mt-1 w-full" value={goal}
            onChange={(e) => setGoal(e.target.value)} placeholder="What does done look like?" disabled={!canEdit} />
        </label>
        <button type="submit" className="btn btn-primary w-full sm:w-auto justify-center" disabled={!canEdit}>
          <Plus size={14} /> Create sprint
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5 mt-4" role="tablist" aria-label="Sprint state">
        {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id}
          onClick={() => setTab(t.id)}
          className={`btn btn-sm apex-tab ${tab === t.id ? "btn-primary" : ""}`}>
          {t.label} <span className="mono text-xs opacity-80">{t.count}</span>
        </button>)}
      </div>

      <div className="space-y-3 mt-3">
        {shown.map((sprint, idx) => {
          const list = issues.filter((i) => i.sprintId === sprint.id);
          const pts = sumPts(list);
          const donePts = sumPts(list.filter((i) => i.status === "done"));
          const pct = pts ? Math.round(donePts / pts * 100) : 0;
          return <section key={sprint.id} className="glass p-4 apex-rise" style={{ animationDelay: `${idx * 60}ms` }} aria-label={sprint.name}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 mr-auto">
                  <h2 className="font-semibold truncate">{sprint.projectKey ? `${sprint.projectKey} · ` : ""}{sprint.name}
                    <span className="pill text-xs ml-2 align-middle capitalize"
                      style={{ color: sprint.state === "active" ? "var(--ok)" : "var(--dim)" }}>{bucket(sprint)}</span>
                  </h2>
                  <p className="text-sm truncate" style={{ color: "var(--dim)" }}>
                    {sprint.goal}{sprint.startLabel ? ` · ${sprint.startLabel}${sprint.endLabel ? ` – ${sprint.endLabel}` : ""}` : ""}
                  </p>
                </div>
                {bucket(sprint) === "completed"
                  ? <PeakMeter pct={pct} label={`${sprint.name} completion`} />
                  : <CapacityDial planned={pts} capacity={vel.avg} />}
              </div>
              <div className="h-2 rounded-full mt-3" style={{ background: "var(--border)" }} role="img"
                aria-label={`${donePts} of ${pts} points done`}>
                <div className="h-2 rounded-full" style={{ width: `${pct}%`, background: "var(--accent)", transition: "width .5s ease" }} />
              </div>
              <p className="mono text-xs mt-1.5" style={{ color: "var(--dim)" }}>{donePts}/{pts} pts · {issueLabel(list.length)}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {list.slice(0, 24).map((i) => <button key={i.id} type="button" className="btn btn-sm"
                    onClick={() => openIssue(i.id)} aria-label={`Open ${i.key}: ${i.title}, ${statusLabel(i.status)}`}>
                    <span className="mono text-xs">{i.key}</span> {bucket(sprint) === "completed" && i.status !== "done" ? "Carried over" : statusLabel(i.status)}
                  </button>)}
                {list.length > 24 && <span className="pill text-xs">+{list.length - 24} more — View issues</span>}
                {list.length === 0 && <span className="text-sm" style={{ color: "var(--dim)" }}>
                    No issues yet — plan some from the backlog.
                  </span>}
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                <button type="button" className="btn btn-sm" onClick={() => drill({ sprintId: sprint.id })}>View issues</button>
                {bucket(sprint) === "upcoming" && <button type="button" className="btn btn-sm btn-primary apex-create" disabled={!canEdit}
                  onClick={async () => {
                    if (sprintApi && !String(sprint.id).startsWith("sp-")) { try { await sprintApi.patch(sprint.id,{state:"active"}); } catch { setToast("Could not start sprint on server."); return; } }
                    update((st) => ({
                      ...st,
                      sprints: st.sprints.map((x) => x.workspaceId === st.workspaceId && (!sprint.projectId || x.projectId === sprint.projectId)
                        ? { ...x, state: x.id === sprint.id ? "active" : x.state === "active" ? "completed" : x.state } : x),
                    }));
                    setTab("active");
                    setToast(`${sprint.name} is now the active sprint.`);
                  }}>Start sprint</button>}
                {sprint.state === "active" && <button type="button" className="btn btn-sm" disabled={!canEdit}
                  onClick={async () => {
                    const unfinished = list.filter((i) => i.status !== "done").length;
                    if (sprintApi && !String(sprint.id).startsWith("sp-")) { try { await sprintApi.patch(sprint.id,{state:"completed"}); } catch { setToast("Could not complete sprint on server."); return; } }
                    update((st) => ({
                      ...st,
                      sprints: st.sprints.map((x) => x.id === sprint.id ? { ...x, state: "completed" } : x),
                      issues: st.issues.map((i) => i.sprintId === sprint.id && i.status !== "done" ? { ...i, sprintId: null } : i),
                      activity: [`${sprint.name} completed; ${unfinished} unfinished issue(s) returned to backlog`, ...st.activity],
                    }));
                    setTab("completed");
                    setToast(`${sprint.name} completed. ${unfinished} unfinished issue(s) back in the backlog.`);
                  }}>Complete sprint</button>}
              </div>
            </section>;
        })}
        {shown.length === 0 && <EmptyState
          title={`No ${tab} sprints`}
          body={tab === "active" ? "Start an upcoming sprint, or create one above, to light up the board."
            : tab === "upcoming" ? "Create the next sprint above, then plan backlog work into it."
            : "Completed sprints land here and feed your capacity and velocity."}
          action={tab !== "upcoming"
            ? <button type="button" className="btn btn-sm btn-primary" onClick={() => setTab("upcoming")}>See upcoming</button>
            : null} />}
      </div>
    </div>;
}

/* ---- Reports: gallery of 7 named reports, scope = header project or
   in-report buttons (kept in sync). Uses state.transitions
   [{issueId,projectKey,from,to,at}] when provided for CFD/control/
   created-vs-resolved; otherwise falls back to created/completed days. ---- */
const REPORTS = [
  { id: "burndown", name: "Burndown", blurb: "Remaining sprint points vs the ideal line." },
  { id: "burnup", name: "Burnup", blurb: "Completed points climbing toward total scope." },
  { id: "sprint", name: "Sprint Report", blurb: "One completed sprint: committed, done, spillover." },
  { id: "velocity", name: "Velocity", blurb: "Committed vs done; portfolio shows per-project pace." },
  { id: "cfd", name: "Cumulative Flow (CFD)", blurb: "Work in each status over time — widening band = pile-up." },
  { id: "control", name: "Control Chart", blurb: "Cycle time per completed issue vs the average." },
  { id: "created", name: "Created vs Resolved", blurb: "New work arriving vs work finished, by day." },
];
function transitionDay(at, todayIdx) {
  if (at === null || at === undefined) return null;
  if (typeof at === "number") {
    if (at > 1e11) return todayIdx - Math.floor((Date.now() - at) / 86400000);
    if (at > 1e9) return todayIdx - Math.floor((Date.now() - at * 1000) / 86400000);
    return at;
  }
  const t = Date.parse(at);
  if (Number.isFinite(t)) return todayIdx - Math.floor((Date.now() - t) / 86400000);
  const n = Number(at);
  return Number.isFinite(n) ? n : null;
}
function Reports({ state, issues, activeSprint, drill, projects = [], portfolioIssues, portfolioSprints, selectedProjectId, onSelectProject, onOpenProject }) {
  const [report, setReport] = useState("burndown");
  const [scope, setScope] = useState(selectedProjectId || "all");
  const [sprintReportId, setSprintReportId] = useState("");
  useEffect(() => { if (selectedProjectId) setScope(selectedProjectId); }, [selectedProjectId]);
  const chooseScope = (id) => { setScope(id); onSelectProject?.(id); };
  const allIssues = portfolioIssues || issues;
  const allSprints = portfolioSprints || state.sprints.filter((sp) => sp.workspaceId === state.workspaceId);
  const scopeProject = scope === "all" ? null : projects.find((p) => p.id === scope) || null;
  const scopeIssues = scopeProject ? allIssues.filter((i) => issueInProject(i, scopeProject)) : allIssues;
  const scopeSprints = dedupeSprints(scopeProject ? allSprints.filter((sp) => sprintInProject(sp, scopeProject, allIssues)) : allSprints);
  const todayIdx = state.todayIdx ?? 6;
  const activeList = scopeSprints.filter((sp) => sp.state === "active");
  const activeIds = activeList.map((sp) => sp.id);
  const sprintIssues = scopeIssues.filter((i) => activeIds.includes(i.sprintId));
  const vel = velocityFor(scopeSprints, scopeIssues);
  // Board and reports share the sprint's real dates: day 1 = starts_on.
  const win = sprintWindow(activeList[0]);
  const sprintToday = win ? win.today : todayIdx;
  const sprintLength = win ? win.length : 11;
  const toSprintDay = (dayIdx) => dayIdx === null || dayIdx === undefined ? null
    : win ? sprintToday - (todayIdx - dayIdx) : dayIdx;

  // Transitions (optional backend data), scoped + normalised to day index.
  const transitions = (Array.isArray(state.transitions) ? state.transitions : [])
    .filter((t) => !scopeProject || !t.projectKey || t.projectKey === scopeProject.key)
    .map((t) => ({ ...t, day: transitionDay(t.at, todayIdx), from: normStatus(t.from), to: normStatus(t.to) }))
    .filter((t) => t.day !== null)
    .sort((a, b) => a.day - b.day);
  const hasTransitions = transitions.length > 0;
  const transByIssue = new Map();
  transitions.forEach((t) => {
    if (!transByIssue.has(t.issueId)) transByIssue.set(t.issueId, []);
    transByIssue.get(t.issueId).push(t);
  });
  const doneDayOf = (i) => {
    const tr = (transByIssue.get(i.id) || []).filter((t) => t.to === "done");
    return tr.length ? tr[tr.length - 1].day : i.completedDay;
  };
  const days = Array.from({ length: 11 }, (_, d) => d);

  // Burndown / burnup (active sprint scope)
  const burnIssues = sprintIssues.map((i) => {
    const d = toSprintDay(doneDayOf(i));
    return { ...i, completedDay: i.status === "done"
      ? Math.max(0, Math.min(sprintToday, d === null || d === undefined ? sprintToday : d))
      : null };
  });
  const burndown = burndownData(burnIssues, activeIds, sprintToday, sprintLength);
  const burnTotal = sumPts(sprintIssues);
  const burnDone = sumPts(sprintIssues.filter((i) => i.status === "done"));
  const burnup = Array.from({ length: sprintLength }, (_, day) => ({
    day: `D${day + 1}`,
    scope: sumPts(sprintIssues.filter((i) => (toSprintDay(i.createdDay ?? 0) ?? 0) <= day)),
    completed: day <= sprintToday
      ? sumPts(burnIssues.filter((i) => i.completedDay !== null && i.completedDay <= day)) : null,
  }));

  // Sprint report
  const completedSprints = scopeSprints.filter((sp) => sp.state === "completed").sort((a, b) => sprintDate(a) - sprintDate(b) || sprintNum(a) - sprintNum(b));
  const sprintReport = completedSprints.find((sp) => sp.id === sprintReportId)
    || completedSprints[completedSprints.length - 1] || null;
  const srIssues = sprintReport ? scopeIssues.filter((i) => i.sprintId === sprintReport.id) : [];
  const srDone = srIssues.filter((i) => i.status === "done");

  // Velocity
  const velocityRows = [...scopeSprints].sort((a, b) => sprintDate(a) - sprintDate(b) || sprintNum(a) - sprintNum(b)).map((sp) => {
    const list = scopeIssues.filter((i) => i.sprintId === sp.id);
    return { name: `${sp.projectKey ? `${sp.projectKey} ` : ""}${sp.name.replace("Sprint ", "S")}`,
      committed: sumPts(list), done: sumPts(list.filter((i) => i.status === "done")),
      avg: vel.avg, id: sp.id };
  });
  const portfolioVelocity = projects.map((proj) => {
    const h = projectHealth(proj, allIssues, allSprints);
    return { name: proj.key, project: proj, health: h, avgVelocity: h.vel.avg ?? 0, open: h.open.length };
  });

  // CFD
  const statusAt = (i, day) => {
    const tr = (transByIssue.get(i.id) || []).map((t) => ({ ...t, day: toSprintDay(t.day) }));
    if (tr.length) {
      if (tr[0].day > day) return "todo";
      let st = tr[0].from || "todo";
      tr.forEach((t) => { if (t.day <= day) st = t.to; });
      return st;
    }
    if ((toSprintDay(i.createdDay ?? 0) ?? 0) > day) return null;
    const cd = toSprintDay(i.completedDay);
    if (cd !== null && cd !== undefined && cd <= day) return "done";
    return i.status === "done" ? "inprogress" : i.status;
  };
  const cfd = Array.from({ length: sprintLength }, (_, day) => {
    const row = { day: `D${day + 1}`, "To do": 0, "In progress": 0, "In review": 0, Done: 0 };
    sprintIssues.forEach((i) => {
      const st = day >= sprintToday ? i.status : statusAt(i, day);
      if (st) row[statusLabel(st)] = (row[statusLabel(st)] || 0) + 1;
    });
    return row;
  });

  // Control chart: cycle time per completed issue
  const controlRows = scopeIssues
    .filter((i) => i.status === "done" && doneDayOf(i) !== null && doneDayOf(i) !== undefined)
    .map((i) => {
      const tr = transByIssue.get(i.id) || [];
      const startTr = tr.find((t) => t.to === "inprogress" || t.to === "inreview");
      const start = startTr ? startTr.day : (i.createdDay ?? doneDayOf(i));
      return { name: i.key, cycle: Math.max(0, doneDayOf(i) - start), end: doneDayOf(i), id: i.id };
    })
    .sort((a, b) => a.end - b.end)
    .slice(-30);
  const cycleAvg = controlRows.length
    ? Math.round(controlRows.reduce((a, r) => a + r.cycle, 0) / controlRows.length * 10) / 10 : null;
  controlRows.forEach((r) => { r.avg = cycleAvg; });

  // Created vs resolved
  const clampDay = (d) => Math.max(0, Math.min(10, d));
  const createdRows = days.map((day) => ({
    day: `D${day}`,
    Created: scopeIssues.filter((i) => clampDay(i.createdDay ?? 0) === day).length,
    Resolved: scopeIssues.filter((i) => {
      const d = doneDayOf(i);
      return d !== null && d !== undefined && clampDay(d) === day;
    }).length,
  }));
  const createdTotal = createdRows.reduce((a, r) => a + r.Created, 0);
  const resolvedTotal = createdRows.reduce((a, r) => a + r.Resolved, 0);

  const insight = {
    burndown: activeList.length ? `${burnTotal - burnDone} of ${burnTotal} pts remaining` : "No active sprint in scope",
    burnup: `${burnDone}/${burnTotal} pts completed`,
    sprint: sprintReport ? `${sprintReport.name}: ${sumPts(srDone)}/${sumPts(srIssues)} pts done` : "No completed sprint yet",
    velocity: scope === "all" ? `${projects.length} projects compared` : vel.avg !== null ? `≈${vel.avg} pts/sprint (last ${vel.samples.length})` : "No completed sprints yet",
    cfd: `${sprintIssues.filter((i) => i.status === "inprogress" || i.status === "inreview").length} in flight on the board`,
    control: cycleAvg !== null ? `Avg cycle ${cycleAvg} days` : "Nothing completed yet",
    created: `${createdTotal} created · ${resolvedTotal} resolved`,
  };
  const scopeName = scopeProject ? `${scopeProject.key} · ${scopeProject.name}` : "All projects (portfolio)";
  const chartBox = (node) => <div className="h-60 sm:h-64 mt-2 min-w-0">{node}</div>;
  const drillBtn = (label, filter) => <button type="button" className="btn btn-sm mt-2" onClick={() => drill(filter)}>{label}</button>;

  return <div className="apex-rise">
      <ApexStyles />
      <p className="mono text-xs" style={{ color: "var(--accent)" }}>REPORTS</p>
      <h1 className="text-2xl font-semibold tracking-tight mt-0.5">Proof, not theatre</h1>
      <p className="text-sm mt-1 max-w-xl" style={{ color: "var(--dim)" }}>
        Counted live from the same issues as the board
        {hasTransitions ? ", using recorded status transitions where available" : ""}.
        Pick a scope, then a report — every chart drills into the work behind it.
      </p>

      <div className="flex flex-wrap items-center gap-1.5 mt-4" role="group" aria-label="Report scope">
        <span className="text-xs font-medium mr-1" style={{ color: "var(--dim)" }}>Scope</span>
        <button type="button" aria-pressed={scope === "all"} onClick={() => chooseScope("all")}
          className={`btn btn-sm apex-tab ${scope === "all" ? "btn-primary" : ""}`}>
          All projects · portfolio
        </button>
        {projects.map((proj) => <button key={proj.id} type="button" aria-pressed={scope === proj.id}
          onClick={() => chooseScope(proj.id)}
          className={`btn btn-sm apex-tab ${scope === proj.id ? "btn-primary" : ""}`}>
          {proj.key} · {proj.name}
        </button>)}
      </div>

      {scope === "all" && projects.length > 0 && <section className="mt-4" aria-label="Portfolio velocity and health">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {portfolioVelocity.map(({ project: proj, health: h }, idx) =>
            <article key={proj.id} className="glass p-4 apex-lift apex-rise min-w-0" style={{ animationDelay: `${idx * 60}ms` }}>
              <div className="flex items-center gap-2 min-w-0">
                <span className="mono text-xs pill shrink-0" style={{ color: "var(--accent)" }}>{proj.key}</span>
                <h2 className="font-semibold truncate">{proj.name}</h2>
                <span className="pill text-xs ml-auto shrink-0"
                  style={{ color: (h.label.startsWith("At risk") || h.label === "Watch") ? "var(--warn)" : h.label === "On track" ? "var(--ok)" : "var(--dim)" }}>{h.label}</span>
              </div>
              <div className="mt-2"><Constellation issues={h.list} /></div>
              <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>
                Velocity {h.vel.avg !== null ? `≈${h.vel.avg} pts/sprint` : "— (no completed sprints)"} ·{" "}
                {h.open.length} open · {h.blocked} blocked · {h.backlog.length} backlog
              </p>
              <div className="flex items-center justify-between gap-2 mt-2">
                <PeakMeter pct={h.pct} label={`${proj.name} overall progress`} />
                <button type="button" className="btn btn-sm" onClick={() => onOpenProject?.(proj.id)}
                  aria-label={`Open ${proj.name} board`}>Open board</button>
              </div>
            </article>)}
        </div>
        <p className="text-xs mt-2" style={{ color: "var(--dim)" }}>
          Portfolio charts below aggregate every project. Select one project above for its own board-level detail.
        </p>
      </section>}

      {/* Report gallery: insight cards, not pill soup */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 mt-4" role="tablist" aria-label="Reports gallery">
        {REPORTS.map((r, idx) => {
          const active = report === r.id;
          return <button key={r.id} type="button" role="tab" aria-selected={active} onClick={() => setReport(r.id)}
            className="glass p-3.5 text-left apex-lift apex-rise min-w-0"
            style={{ animationDelay: `${idx * 45}ms`,
              outline: active ? "2px solid color-mix(in srgb, var(--accent) 60%, transparent)" : undefined }}>
            <span className="flex items-center gap-2">
              <svg width="26" height="18" viewBox="0 0 26 18" aria-hidden="true" className="shrink-0">
                <path d="M2 16 L13 2 L19 10 L22 7 L25 16" fill="none"
                  stroke={active ? "var(--accent)" : "var(--dim)"} strokeWidth="1.8" strokeLinejoin="round" />
                <circle cx="13" cy="2" r="1.6" fill={active ? "var(--accent)" : "var(--dim)"} />
              </svg>
              <span className="font-semibold text-sm leading-tight">{r.name}</span>
            </span>
            <span className="block text-xs mt-1.5 leading-snug" style={{ color: "var(--dim)" }}>{r.blurb}</span>
            <span className="block mono text-[11px] mt-2 truncate" style={{ color: "var(--accent)" }}>{insight[r.id]}</span>
          </button>;
        })}
      </div>

      <section className="glass p-4 mt-3 apex-rise min-w-0" key={`${report}-${scope}`}
        aria-label={`${REPORTS.find((r) => r.id === report)?.name} report, ${scopeName}`}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-lg font-semibold">{REPORTS.find((r) => r.id === report)?.name}</h2>
          <span className="pill text-xs" style={{ color: "var(--accent)" }}>{scopeName}</span>
          <span className="text-sm ml-auto" style={{ color: "var(--dim)" }}>{insight[report]}</span>
        </div>

        {report === "burndown" && (activeList.length === 0
          ? <p className="text-sm mt-3" style={{ color: "var(--dim)" }}>No active sprint in this scope. Start one from Sprints and the burndown lights up.</p>
          : <>
            <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>
              {activeList.map((sp) => `${sp.name}${sp.startLabel ? ` (${sp.startLabel} – ${sp.endLabel})` : ""}`).join(" + ")} — remaining points by sprint day (today is day {sprintToday + 1} of {sprintLength}) against the ideal line.
            </p>
            {chartBox(<Chart kind="line" data={burndown} xLabel="Sprint day" yLabel="Remaining points" series={[
              { key: "remaining", name: "Remaining points", color: "var(--accent)" },
              { key: "ideal", name: "Ideal", color: "#9aa1b1", dashed: true },
            ]} />)}
            {drillBtn("Drill into sprint issues", { sprintIds: activeIds, sprintId: activeIds[0] })}
          </>)}

        {report === "burnup" && (activeList.length === 0
          ? <p className="text-sm mt-3" style={{ color: "var(--dim)" }}>No active sprint in this scope yet.</p>
          : <>
            <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>
              Completed points climbing the peak toward total scope. A rising scope line means work was added mid-sprint.
            </p>
            {chartBox(<Chart kind="line" data={burnup} xLabel="Sprint day" yLabel="Points" series={[
              { key: "completed", name: "Completed points", color: "var(--accent)" },
              { key: "scope", name: "Total scope", color: "#9aa1b1", dashed: true },
            ]} />)}
            {drillBtn("Drill into sprint issues", { sprintIds: activeIds, sprintId: activeIds[0] })}
          </>)}

        {report === "sprint" && (sprintReport === null
          ? <p className="text-sm mt-3" style={{ color: "var(--dim)" }}>No completed sprint in this scope yet. Complete one and its report — committed vs done — lands here.</p>
          : <>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <label className="text-xs font-medium flex items-center gap-2">Completed sprint
                <select aria-label="Completed sprint for sprint report" className="!py-1.5"
                  value={sprintReport.id} onChange={(e) => setSprintReportId(e.target.value)}>
                  {completedSprints.map((sp) => <option key={sp.id} value={sp.id}>
                    {sp.projectKey ? `${sp.projectKey} · ` : ""}{sp.name}
                  </option>)}
                </select>
              </label>
              <PeakMeter pct={sumPts(srIssues) ? Math.round(sumPts(srDone) / sumPts(srIssues) * 100) : 0}
                label={`${sprintReport.name} completion`} />
              <span className="text-xs" style={{ color: "var(--dim)" }}>
                {srDone.length}/{srIssues.length} issues done · {srIssues.length - srDone.length} not done
                {sprintReport.goal ? ` · Goal: ${sprintReport.goal}` : ""}
              </span>
            </div>
            {chartBox(<Chart kind="bar" xKey="name" xLabel="" yLabel="Points"
              data={[{ name: sprintReport.name, Committed: sumPts(srIssues), Done: sumPts(srDone),
                "Not done": sumPts(srIssues) - sumPts(srDone) }]}
              series={[
                { key: "Committed", name: "Committed", color: "#9aa1b1" },
                { key: "Done", name: "Done", color: "var(--accent)" },
                { key: "Not done", name: "Not done", color: "#b45309" },
              ]} />)}
            <div className="overflow-x-auto mt-2">
              <table className="w-full min-w-[520px] text-sm">
                <thead><tr className="text-left text-xs" style={{ color: "var(--dim)" }}>
                  <th className="py-1.5 pr-2 font-medium">Key</th><th className="py-1.5 pr-2 font-medium">Issue</th>
                  <th className="py-1.5 pr-2 font-medium">Status</th><th className="py-1.5 pr-2 font-medium">Pts</th>
                  <th className="py-1.5 font-medium">Assignee</th>
                </tr></thead>
                <tbody>
                  {srIssues.slice(0, 50).map((i) => <tr key={i.id} className="apex-row" style={{ borderTop: "1px solid var(--border)" }}>
                    <td className="py-1.5 pr-2 mono text-xs">{i.key}</td>
                    <td className="py-1.5 pr-2">{i.title}</td>
                    <td className="py-1.5 pr-2"><span className="pill text-xs">{statusLabel(i.status)}</span></td>
                    <td className="py-1.5 pr-2 mono text-xs">{i.points}</td>
                    <td className="py-1.5">{i.assignee}</td>
                  </tr>)}
                </tbody>
              </table>
              {srIssues.length > 50 && <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>Showing 50 of {srIssues.length} — drill in for the rest.</p>}
              {srIssues.length === 0 && <p className="text-sm mt-2" style={{ color: "var(--dim)" }}>
                No issues remain attached to this sprint (unfinished work returns to the backlog on completion).
              </p>}
            </div>
            {drillBtn(`Drill into ${sprintReport.name} issues`, { sprintId: sprintReport.id })}
          </>)}

        {report === "velocity" && <>
          <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>
            {scope === "all"
              ? "Average points done per sprint (last 3 completed) for each project. Select a project above for sprint-by-sprint detail."
              : `Points committed vs done per sprint${vel.avg !== null ? `; dashed line is capacity ≈${vel.avg} pts` : ""}. Click a bar for that sprint's issues.`}
          </p>
          {scope === "all"
            ? chartBox(<Chart kind="bar" data={portfolioVelocity} xKey="name" xLabel="Project" yLabel="Avg pts / sprint" series={[
                { key: "avgVelocity", name: "Avg velocity (last 3 completed)", color: "var(--accent)",
                  onClick: (d) => { if (d?.project) chooseScope(d.project.id); } },
              ]} />)
            : chartBox(<Chart kind="bar" data={velocityRows} xKey="name" xLabel="Sprint" yLabel="Points" series={[
                { key: "committed", name: "Committed", color: "#9aa1b1", fillOpacity: 0.8,
                  onClick: (d) => { if (d?.id) drill({ sprintId: d.id }); } },
                { key: "done", name: "Done", color: "var(--accent)",
                  onClick: (d) => { if (d?.id) drill({ sprintId: d.id, status: "done" }); } },
                ...(vel.avg !== null ? [{ key: "avg", name: "Capacity (avg)", color: "#b45309", type: "line", dashed: true }] : []),
              ]} />)}
        </>}

        {report === "cfd" && <>
          <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>
            Active-sprint issues per status by sprint day{hasTransitions ? ", reconstructed from recorded transitions" : ", from created/completed days"}. Today reconciles to the board.
            A widening band means work is piling up there.
          </p>
          {chartBox(<Chart kind="area" data={cfd} xLabel="Day" yLabel="Issues" series={[
            { key: "To do", name: "To do", color: "#9aa1b1", stack: true },
            { key: "In progress", name: "In progress", color: "#5E6AD2", stack: true },
            { key: "In review", name: "In review", color: "#b45309", stack: true },
            { key: "Done", name: "Done", color: "#067647", stack: true },
          ]} />)}
          {drillBtn("Drill into in-progress work", { status: "inprogress" })}
        </>}

        {report === "control" && (controlRows.length === 0
          ? <p className="text-sm mt-3" style={{ color: "var(--dim)" }}>Nothing completed in this scope yet — cycle times appear as work finishes.</p>
          : <>
            <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>
              Days from starting to done for the last {controlRows.length} completed issues
              {hasTransitions ? " (from transitions)" : " (created → completed)"}. Dashed line is the average;
              bars far above it are worth a retro conversation.
            </p>
            {chartBox(<Chart kind="bar" data={controlRows} xKey="name" xLabel="Completed issue" yLabel="Cycle days" series={[
              { key: "cycle", name: "Cycle days", color: "var(--accent)" },
              { key: "avg", name: "Average", color: "#b45309", type: "line", dashed: true },
            ]} />)}
            {drillBtn("Drill into completed work", { status: "done" })}
          </>)}

        {report === "created" && <>
          <p className="text-xs mt-1" style={{ color: "var(--dim)" }}>
            New issues created vs resolved per day over the last 11 days (older work counts at the window start).
            {createdTotal > resolvedTotal
              ? " Intake is outrunning completion — the backlog will grow."
              : " Completion is keeping up with intake."}
          </p>
          {chartBox(<Chart kind="bar" data={createdRows} xLabel="Day" yLabel="Issues" series={[
            { key: "Created", name: "Created", color: "#9aa1b1" },
            { key: "Resolved", name: "Resolved", color: "var(--accent)" },
          ]} />)}
          {drillBtn("Drill into open work", { status: "todo" })}
        </>}
      </section>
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
                  {r.title} · {r.priority} · {ptsLabel(r.points)}{synced ? "" : ` · ${r.assignee}`} · {statusLabel(r.status)}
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
        `Imported ${issueLabel(imported.length)} from Jira CSV`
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
  useEffect(()=>{let live=true;if(state.mode==="synced"&&!issue.desc){issueDetailRemote(issue.id).then(row=>{if(live&&row?.description)update(st=>({...st,issues:st.issues.map(i=>i.id===issue.id?{...i,desc:row.description}:i)}));}).catch(()=>null);}return()=>{live=false};},[issue.id]);
  const peekProject = (state.projects || []).find((p) => p.id === issue.projectId || p.key === issue.projectKey)
    || { id: issue.projectId, key: issue.projectKey };
  const sprints = sprintOptionsForProject(
    state.sprints.filter((s) => s.workspaceId === issue.workspaceId),
    peekProject, state.issues || [], { currentId: issue.sprintId });
  const people = peopleOptions(state, [issue.assignee, issue.reporter]);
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
              {people.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Reporter
            <select aria-label="Issue reporter" className="block w-full mt-1"
              value={issue.reporter || issue.assignee} disabled={!canEdit}
              onChange={(e) => patchIssue(issue.id, { reporter: e.target.value }, `${issue.key} reporter set to ${e.target.value}`)}>
              {people.map((name) => <option key={name} value={name}>{name}</option>)}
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
              {sprints.map((s) => <option key={s.id} value={s.id}>{sprintOptionLabel(s)}</option>)}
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
  const [reporter, setReporter] = useState(state.user?.name ?? state.members[0]?.name ?? "");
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
        reporter,
        sprintId: sprintId || null,
        workspaceId: state.workspaceId,
        projectId: project?.id || null, projectKey: project?.key || null, projectName: project?.name || "",
        labels: [...(project ? [project.name] : []), `assignee:${assignee}`, `reporter:${reporter}`],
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
          <label className="text-xs font-medium col-span-2 sm:col-span-2 min-w-0">Project
            <select aria-label="New issue project" className="block w-full mt-1 min-w-0" value={projectId}
              title={project ? `${project.key} · ${project.name}` : "Project"}
              onChange={(e)=>{setProjectId(e.target.value); setSprintId("");}}>
              {projectOptions(state.projects).map(p=><option key={p.id} value={p.id}>{p.key} · {p.name}</option>)}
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
              {peopleOptions(state).map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Reporter
            <select aria-label="New issue reporter" className="block w-full mt-1" value={reporter}
              onChange={(e) => setReporter(e.target.value)}>
              {peopleOptions(state, [reporter]).map((name) => <option key={name} value={name}>{name}</option>)}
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
              {sprintOptionsForProject(state.portfolioSprints || state.sprints, project, state.portfolioIssues || state.issues || [])
                .map((s) => <option key={s.id} value={s.id}>{sprintOptionLabel(s)}</option>)}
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
