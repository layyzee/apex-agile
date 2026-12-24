'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Home,
  Clock,
  Star,
  FolderOpen,
  FileText,
  Plus,
  ChevronRight,
  ChevronDown,
  Search,
  Check,
  Trash2,
  Eye,
  Pencil,
  Link2,
  ArrowLeft,
  Sparkles,
  ClipboardList,
  GitBranch,
  BarChart3,
  MessageSquare,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import RetroBoard from './RetroBoard';

const PAGE_TEMPLATES = [
  {
    id: 'project-plan',
    label: 'Project plan',
    kind: 'Document template',
    icon: ClipboardList,
    title: 'Project Plan — ',
    content: `## Objective\nDefine the scope, milestones, and owners for this initiative.\n\n## Milestones\n- [ ] Discovery & technical design\n- [ ] Implementation & QA soak\n- [ ] Production rollout\n\n## Stakeholders\n- Delivery Lead: Balaji Palani`,
  },
  {
    id: 'status-report',
    label: 'Status report',
    kind: 'Document template',
    icon: BarChart3,
    title: 'Weekly Status Report — ',
    content: `## Executive summary\nOn track for current sprint commitment.\n\n## Completed this week\n- \n\n## Risks & blockers\n- None reported`,
  },
  {
    id: 'decision',
    label: 'Decision documentation',
    kind: 'Document template',
    icon: GitBranch,
    title: 'ADR — ',
    content: `## Context\nWhat problem are we solving and what constraints apply?\n\n## Decision\nDescribe the chosen approach and trade-offs.\n\n## Consequences\nWhat follow-up work or migrations are required?`,
  },
  {
    id: 'retrospective',
    label: 'Sprint retrospective',
    kind: 'Retro template',
    icon: MessageSquare,
    title: 'Sprint Retrospective — ',
    content: `## What went well\n- \n\n## What we can improve\n- \n\n## Action items\n- [ ] `,
  },
];

function formatDate(dateStr) {
  if (!dateStr) return 'Just now';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function renderMarkdownPreview(text = '') {
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} className="h-3" />;
    if (trimmed.startsWith('## ')) {
      return (
        <h2 key={idx} className="font-headline text-lg font-semibold text-slate-900 dark:text-white mt-5 mb-2">
          {trimmed.slice(3)}
        </h2>
      );
    }
    if (trimmed.startsWith('# ')) {
      return (
        <h1 key={idx} className="font-headline text-xl font-semibold text-slate-900 dark:text-white mt-5 mb-2">
          {trimmed.slice(2)}
        </h1>
      );
    }
    if (trimmed.startsWith('- [x] ') || trimmed.startsWith('- [X] ')) {
      return (
        <div key={idx} className="flex items-start gap-2 py-0.5 text-sm text-slate-600 dark:text-slate-300">
          <span className="mt-1 w-3.5 h-3.5 rounded border border-blue-600 bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Check className="w-2.5 h-2.5" />
          </span>
          <span className="line-through text-slate-400 dark:text-slate-500">{trimmed.slice(6)}</span>
        </div>
      );
    }
    if (trimmed.startsWith('- [ ] ')) {
      return (
        <div key={idx} className="flex items-start gap-2 py-0.5 text-sm text-slate-700 dark:text-slate-300">
          <span className="mt-1 w-3.5 h-3.5 rounded border border-slate-300 dark:border-slate-600 shrink-0" />
          <span>{trimmed.slice(6)}</span>
        </div>
      );
    }
    if (trimmed.startsWith('- ')) {
      return (
        <div key={idx} className="flex items-start gap-2 py-0.5 text-sm text-slate-700 dark:text-slate-300 pl-1">
          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
          <span>{trimmed.slice(2)}</span>
        </div>
      );
    }
    if (/^\d+\.\s/.test(trimmed)) {
      const [num, ...rest] = trimmed.split(/\.\s/);
      return (
        <div key={idx} className="flex items-start gap-2 py-0.5 text-sm text-slate-700 dark:text-slate-300 pl-1">
          <span className="font-mono text-xs text-slate-500 mt-0.5 tabular-nums">{num}.</span>
          <span>{rest.join('. ')}</span>
        </div>
      );
    }
    return (
      <p key={idx} className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {line}
      </p>
    );
  });
}

export default function ConfluenceView({
  issues = [],
  currentUser,
  currentProject,
  activeSprint,
  initialPageId = null,
  isMobileOpen = false,
  onCloseMobile,
  onSelectIssue,
  onIssueCreated,
  onSwitchToJira,
}) {
  const [spaces, setSpaces] = useState([]);
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(true);

  const [navSection, setNavSection] = useState('home'); // 'home' | 'recent' | 'starred' | 'space'
  const [selectedSpaceId, setSelectedSpaceId] = useState('spc-plat');
  const [selectedPageId, setSelectedPageId] = useState(initialPageId);

  useEffect(() => {
    if (initialPageId) {
      setSelectedPageId(initialPageId);
      setIsEditing(false);
    }
  }, [initialPageId]);
  const [searchTerm, setSearchTerm] = useState('');

  // Editor state
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [isNewSpaceOpen, setIsNewSpaceOpen] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [showIssuePicker, setShowIssuePicker] = useState(false);

  const loadConfluence = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/pages');
      const data = await res.json();
      if (data.success) {
        setSpaces(data.spaces || []);
        setPages(data.pages || []);
      }
    } catch (err) {
      console.error('Failed to load Confluence pages:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfluence();
  }, []);

  const selectedPage = useMemo(
    () => pages.find((p) => p.id === selectedPageId) || null,
    [pages, selectedPageId]
  );

  const selectedSpace = useMemo(
    () => spaces.find((s) => s.id === selectedSpaceId) || spaces[0] || null,
    [spaces, selectedSpaceId]
  );

  useEffect(() => {
    if (selectedPage) {
      setDraftTitle(selectedPage.title);
      setDraftContent(selectedPage.content);
    }
  }, [selectedPage?.id]);

  const filteredPages = useMemo(() => {
    let list = pages;
    if (navSection === 'starred') {
      list = list.filter((p) => p.is_starred);
    } else if (navSection === 'space' && selectedSpaceId) {
      list = list.filter((p) => p.space_id === selectedSpaceId);
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          (p.space_name && p.space_name.toLowerCase().includes(q))
      );
    }
    return list;
  }, [pages, navSection, selectedSpaceId, searchTerm]);

  const spaceTreePages = useMemo(() => {
    const inSpace = pages.filter((p) => p.space_id === selectedSpaceId);
    const roots = inSpace.filter((p) => !p.parent_id);
    const childrenMap = {};
    for (const p of inSpace) {
      if (p.parent_id) {
        childrenMap[p.parent_id] = childrenMap[p.parent_id] || [];
        childrenMap[p.parent_id].push(p);
      }
    }
    return { roots, childrenMap };
  }, [pages, selectedSpaceId]);

  const handleCreatePage = async (template = null, parentId = null) => {
    const targetSpaceId = selectedSpaceId || spaces[0]?.id || 'spc-plat';
    const title = template
      ? `${template.title}${new Date().toISOString().slice(0, 10)}`
      : 'Untitled page';
    const content = template ? template.content : '## Overview\nStart writing here.';
    try {
      const res = await fetch('/api/pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          space_id: targetSpaceId,
          parent_id: parentId,
          title,
          content,
          status: 'draft',
          template_type: template?.id || 'blank',
          author_name: currentUser?.name || 'Balaji Palani',
        }),
      });
      const data = await res.json();
      if (data.success && data.page) {
        setPages((prev) => [data.page, ...prev]);
        setSelectedSpaceId(data.page.space_id);
        setSelectedPageId(data.page.id);
        setIsEditing(true);
        toast.success('Draft page created');
      }
    } catch {
      toast.error('Failed to create page');
    }
  };

  const handleSavePage = async (nextStatus = null) => {
    if (!selectedPage) return;
    setSaving(true);
    try {
      const res = await fetch('/api/pages', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedPage.id,
          title: draftTitle.trim() || 'Untitled page',
          content: draftContent,
          status: nextStatus || selectedPage.status,
        }),
      });
      const data = await res.json();
      if (data.success && data.page) {
        setPages((prev) => prev.map((p) => (p.id === data.page.id ? data.page : p)));
        setIsEditing(false);
        toast.success(nextStatus === 'published' ? 'Page published' : 'Changes saved');
      }
    } catch {
      toast.error('Failed to save page');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStar = async (page) => {
    try {
      const res = await fetch('/api/pages', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: page.id,
          is_starred: page.is_starred ? 0 : 1,
        }),
      });
      const data = await res.json();
      if (data.success && data.page) {
        setPages((prev) => prev.map((p) => (p.id === data.page.id ? data.page : p)));
      }
    } catch {
      toast.error('Failed to update star');
    }
  };

  const handleLinkIssue = async (issueKey) => {
    if (!selectedPage) return;
    const currentKeys = (selectedPage.linked_issue_keys || '')
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    const nextKeys = currentKeys.includes(issueKey)
      ? currentKeys.filter((k) => k !== issueKey)
      : [...currentKeys, issueKey];

    try {
      const res = await fetch('/api/pages', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedPage.id,
          linked_issue_keys: nextKeys.join(','),
        }),
      });
      const data = await res.json();
      if (data.success && data.page) {
        setPages((prev) => prev.map((p) => (p.id === data.page.id ? data.page : p)));
        setShowIssuePicker(false);
      }
    } catch {
      toast.error('Failed to update linked issues');
    }
  };

  const handleDeletePage = async (pageId) => {
    try {
      const res = await fetch(`/api/pages?id=${pageId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setPages((prev) => prev.filter((p) => p.id !== pageId && p.parent_id !== pageId));
        if (selectedPageId === pageId) setSelectedPageId(null);
        toast.success('Page deleted');
      }
    } catch {
      toast.error('Failed to delete page');
    }
  };

  const handleCreateSpace = async (e) => {
    e.preventDefault();
    if (!newSpaceName.trim()) return;
    try {
      const res = await fetch('/api/pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'space', name: newSpaceName.trim() }),
      });
      const data = await res.json();
      if (data.success && data.space) {
        setSpaces((prev) => [...prev, data.space]);
        setSelectedSpaceId(data.space.id);
        setNavSection('space');
        setSelectedPageId(null);
        setNewSpaceName('');
        setIsNewSpaceOpen(false);
        toast.success(`Space "${data.space.name}" created`);
      }
    } catch {
      toast.error('Failed to create space');
    }
  };

  const linkedIssueList = useMemo(() => {
    if (!selectedPage?.linked_issue_keys) return [];
    const keys = selectedPage.linked_issue_keys
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    return keys.map((k) => ({
      key: k,
      issue: issues.find((i) => i.key === k) || null,
    }));
  }, [selectedPage, issues]);

  const sidebarInner = (
    <div className="flex flex-col h-full justify-between">
      <div className="flex flex-col gap-5">
        {isMobileOpen && (
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800 md:hidden">
            <span className="font-headline text-sm font-semibold text-slate-900 dark:text-white">
              Confluence
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {/* Primary Confluence Nav */}
        <nav aria-label="Confluence navigation" className="flex flex-col gap-0.5">
          <button
            type="button"
            onClick={() => {
              setNavSection('home');
              setSelectedPageId(null);
              if (onCloseMobile) onCloseMobile();
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm text-left cursor-pointer transition-colors ${
              navSection === 'home' && !selectedPageId
                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>For you</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNavSection('recent');
              setSelectedPageId(null);
              if (onCloseMobile) onCloseMobile();
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm text-left cursor-pointer transition-colors ${
              navSection === 'recent' && !selectedPageId
                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>Recent</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNavSection('starred');
              setSelectedPageId(null);
              if (onCloseMobile) onCloseMobile();
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm text-left cursor-pointer transition-colors ${
              navSection === 'starred' && !selectedPageId
                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Star className="w-4 h-4 shrink-0" />
            <span>Starred</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNavSection('retro');
              setSelectedPageId(null);
              if (onCloseMobile) onCloseMobile();
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm text-left cursor-pointer transition-colors ${
              navSection === 'retro' && !selectedPageId
                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>Sprint retro board</span>
          </button>
        </nav>

        {/* Spaces List */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between px-2.5 pb-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Spaces
            </span>
            <button
              type="button"
              onClick={() => setIsNewSpaceOpen((v) => !v)}
              aria-label="Create space"
              className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {isNewSpaceOpen && (
            <form onSubmit={handleCreateSpace} className="px-2 pb-2 flex gap-1.5">
              <input
                type="text"
                value={newSpaceName}
                onChange={(e) => setNewSpaceName(e.target.value)}
                placeholder="Space name"
                className="flex-1 min-w-0 px-2 py-1 text-xs rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="px-2 py-1 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
              >
                Add
              </button>
            </form>
          )}

          <div className="flex flex-col gap-0.5">
            {spaces.map((spc) => {
              const isActive = navSection === 'space' && selectedSpaceId === spc.id;
              return (
                <button
                  key={spc.id}
                  type="button"
                  onClick={() => {
                    setSelectedSpaceId(spc.id);
                    setNavSection('space');
                    setSelectedPageId(null);
                    if (onCloseMobile) onCloseMobile();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm text-left cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-medium'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <FolderOpen className="w-4 h-4 shrink-0" />
                  <span className="truncate">{spc.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Nested Page Tree for Active Space */}
        {selectedSpace && (
          <div className="flex flex-col gap-1 border-t border-slate-200/80 dark:border-slate-800 pt-4">
            <div className="flex items-center justify-between px-2.5 pb-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {selectedSpace.name} pages
              </span>
              <button
                type="button"
                onClick={() => handleCreatePage(null, null)}
                aria-label="New page in space"
                className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-col gap-0.5">
              {spaceTreePages.roots.map((rootPage) => {
                const children = spaceTreePages.childrenMap[rootPage.id] || [];
                const isRootSelected = selectedPageId === rootPage.id;
                return (
                  <div key={rootPage.id} className="flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPageId(rootPage.id);
                        setIsEditing(false);
                        if (onCloseMobile) onCloseMobile();
                      }}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-colors ${
                        isRootSelected
                          ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-medium'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate flex-1">{rootPage.title}</span>
                    </button>
                    {children.map((child) => {
                      const isChildSelected = selectedPageId === child.id;
                      return (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => {
                            setSelectedPageId(child.id);
                            setIsEditing(false);
                            if (onCloseMobile) onCloseMobile();
                          }}
                          className={`w-full flex items-center gap-2 pl-7 pr-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-colors ${
                            isChildSelected
                              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-medium'
                              : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate flex-1">{child.title}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Back to Jira Shortcut */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            if (onCloseMobile) onCloseMobile();
            if (onSwitchToJira) onSwitchToJira();
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Jira board</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden bg-slate-50/50 dark:bg-slate-950">
      {/* Desktop Confluence Left Navigation Rail */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-3 overflow-y-auto">
        {sidebarInner}
      </aside>

      {/* Mobile Confluence Drawer */}
      {isMobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col z-10 overflow-y-auto">
            {sidebarInner}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 overflow-y-auto p-6 sm:p-8">
        {loading ? (
          <div className="max-w-4xl mx-auto text-sm text-slate-500">Loading pages...</div>
        ) : navSection === 'retro' && !selectedPage ? (
          <RetroBoard
            currentProject={currentProject}
            activeSprint={activeSprint}
            currentUser={currentUser}
            onIssueCreated={onIssueCreated}
          />
        ) : selectedPage ? (
          /* Page Reader / Editor View */
          <div className="max-w-4xl mx-auto flex flex-col gap-5">
            {/* Breadcrumb & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => setSelectedPageId(null)}
                  className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Confluence
                </button>
                <span>/</span>
                <span>{selectedPage.space_name}</span>
                <span>/</span>
                <span className="text-slate-800 dark:text-slate-200 font-medium truncate max-w-[240px]">
                  {selectedPage.title}
                </span>
                {selectedPage.status === 'draft' && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    Draft
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleStar(selectedPage)}
                  aria-label="Star page"
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                    selectedPage.is_starred
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-500'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Star className="w-4 h-4" fill={selectedPage.is_starred ? 'currentColor' : 'none'} />
                </button>

                {isEditing ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSavePage('draft')}
                      disabled={saving}
                      className="h-8 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Save draft
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSavePage('published')}
                      disabled={saving}
                      className="h-8 px-3.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
                    >
                      {saving ? 'Saving...' : 'Publish'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleDeletePage(selectedPage.id)}
                  aria-label="Delete page"
                  className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Document Surface */}
            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col gap-5">
              {isEditing ? (
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Page title"
                  className="font-headline text-2xl font-semibold text-slate-900 dark:text-white bg-transparent border-b border-slate-200 dark:border-slate-800 pb-2 focus:outline-none focus:border-blue-500"
                />
              ) : (
                <h1 className="font-headline text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
                  {selectedPage.title}
                </h1>
              )}

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span>By {selectedPage.author_name}</span>
                <span>·</span>
                <span className="tabular-nums">Updated {formatDate(selectedPage.updated_at)}</span>
              </div>

              {/* Linked Jira Issues Bar */}
              <div className="flex flex-wrap items-center gap-2 py-2.5 px-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Linked Jira issues:</span>
                </span>
                {linkedIssueList.map(({ key, issue }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (issue && onSelectIssue) {
                        onSelectIssue(issue);
                      } else {
                        toast.info(`${key} is in another project or archived`);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-blue-600 dark:text-blue-400 hover:border-blue-400 cursor-pointer"
                  >
                    <span>{key}</span>
                    {issue && (
                      <span className="font-sans text-slate-600 dark:text-slate-300 truncate max-w-[160px]">
                        {issue.title}
                      </span>
                    )}
                  </button>
                ))}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowIssuePicker((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Link issue</span>
                  </button>

                  {showIssuePicker && (
                    <div className="absolute left-0 top-full mt-1 w-72 max-h-56 overflow-y-auto rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-1 z-20">
                      {issues.slice(0, 12).map((iss) => {
                        const isLinked = linkedIssueList.some((l) => l.key === iss.key);
                        return (
                          <button
                            key={iss.id}
                            type="button"
                            onClick={() => handleLinkIssue(iss.key)}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-xs text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-blue-600 dark:text-blue-400 shrink-0">{iss.key}</span>
                              <span className="truncate text-slate-700 dark:text-slate-300">{iss.title}</span>
                            </div>
                            {isLinked && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Body */}
              {isEditing ? (
                <textarea
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  rows={16}
                  placeholder="Write using Markdown (## Headings, - [ ] Checklists, - Bullets)..."
                  className="w-full rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-sm font-mono text-slate-800 dark:text-slate-200 leading-relaxed focus:outline-none focus:border-blue-500"
                />
              ) : (
                <div className="pt-1 flex flex-col gap-1">
                  {renderMarkdownPreview(selectedPage.content)}
                </div>
              )}
            </article>
          </div>
        ) : (
          /* Confluence Home ("For you") / Space Directory */
          <div className="max-w-5xl mx-auto flex flex-col gap-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-headline text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
                  {navSection === 'space' && selectedSpace
                    ? selectedSpace.name
                    : navSection === 'starred'
                    ? 'Starred pages'
                    : navSection === 'recent'
                    ? 'Recent pages'
                    : 'For you'}
                </h1>
                {navSection === 'space' && selectedSpace?.description && (
                  <p className="text-sm text-slate-500 mt-1">{selectedSpace.description}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex items-center w-56 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus-within:border-blue-500">
                  <Search className="w-3.5 h-3.5 text-slate-400 ml-2.5" />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter pages"
                    className="w-full px-2 py-1.5 bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleCreatePage(null, null)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New page</span>
                </button>
              </div>
            </div>

            {/* Recommended Templates (shown on Home) */}
            {navSection === 'home' && !searchTerm && (
              <section className="flex flex-col gap-3">
                <h2 className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Recommended templates
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {PAGE_TEMPLATES.map((tpl) => {
                    const Icon = tpl.icon;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleCreatePage(tpl)}
                        className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 text-left flex flex-col gap-3 cursor-pointer transition-colors"
                      >
                        <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{tpl.label}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{tpl.kind}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Pick up where you left off / Page List */}
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {navSection === 'home' ? 'Pick up where you left off' : 'Pages'}
              </h2>
              {filteredPages.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
                  No pages match your filter. Create one to get started.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredPages.map((page) => (
                    <div
                      key={page.id}
                      onClick={() => {
                        setSelectedPageId(page.id);
                        setSelectedSpaceId(page.space_id);
                        setIsEditing(false);
                      }}
                      className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 cursor-pointer flex flex-col justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white line-clamp-2">
                              {page.title}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">{page.space_name}</p>
                          </div>
                        </div>
                        {page.status === 'draft' && (
                          <span className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                            Draft
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <span className="truncate">{page.author_name}</span>
                        <span className="tabular-nums shrink-0">{formatDate(page.updated_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
