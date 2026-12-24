'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  FolderGit2,
  CheckSquare,
  Bug,
  Bookmark,
  FileText,
  ArrowRight,
  AlertCircle,
  Clock,
} from 'lucide-react';
import Avatar from './Avatar';

export default function ForYouView({
  projects = [],
  currentProject,
  issues = [],
  states = [],
  currentUser,
  onSelectProject,
  onSelectIssue,
  onOpenConfluencePage,
  setActiveView,
}) {
  const [activeTab, setActiveTab] = useState('worked'); // 'assigned' | 'worked' | 'blocked' | 'all'
  const [recentPages, setRecentPages] = useState([]);

  useEffect(() => {
    fetch('/api/pages')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.pages) {
          setRecentPages(d.pages.slice(0, 4));
        }
      })
      .catch(() => {});
  }, []);

  const currentUserName = (currentUser?.name || 'Balaji Palani').toLowerCase();

  const assignedToMe = useMemo(
    () =>
      issues.filter(
        (i) => i.assignee && i.assignee.toLowerCase().includes(currentUserName.split(' ')[0])
      ),
    [issues, currentUserName]
  );

  const workedOn = useMemo(() => {
    return [...issues].sort(
      (a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0)
    );
  }, [issues]);

  const blockedOrUrgent = useMemo(
    () =>
      issues.filter(
        (i) =>
          Boolean(i.is_blocked) ||
          ['critical', 'high'].includes((i.priority || '').toLowerCase())
      ),
    [issues]
  );

  const tabItems = useMemo(() => {
    if (activeTab === 'assigned') return assignedToMe;
    if (activeTab === 'blocked') return blockedOrUrgent;
    if (activeTab === 'all') return issues;
    return workedOn;
  }, [activeTab, assignedToMe, blockedOrUrgent, issues, workedOn]);

  const getStatusName = (statusId) => {
    return states.find((s) => s.id === statusId)?.name || 'To Do';
  };

  return (
    <main className="flex-1 min-w-0 overflow-y-auto p-6 sm:p-8 flex flex-col gap-8">
      <div className="max-w-5xl w-full mx-auto flex flex-col gap-8">
        {/* Recommended Spaces */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h1 className="font-headline text-lg font-semibold text-slate-900 dark:text-white">
              Recommended spaces
            </h1>
            <button
              type="button"
              onClick={() => setActiveView('projects')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View all spaces
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {projects.map((proj) => {
              const isCurrent = currentProject?.id === proj.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => {
                    if (onSelectProject) onSelectProject(proj);
                    setActiveView('board');
                  }}
                  className={`p-4 rounded-xl bg-white dark:bg-slate-900 border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                    isCurrent
                      ? 'border-blue-500 ring-1 ring-blue-500/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-blue-400'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-200/70 dark:border-blue-800/50 flex items-center justify-center shrink-0">
                    <FolderGit2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {proj.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {proj.methodology === 'kanban' ? 'Kanban space' : 'Software space'} · {proj.key}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* For You Tabbed Worklist */}
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="font-headline text-lg font-semibold text-slate-900 dark:text-white">
              For you
            </h2>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-lg border border-slate-200/80 dark:border-slate-800">
              {[
                { id: 'worked', label: 'Worked on', count: workedOn.length },
                { id: 'assigned', label: 'Assigned to me', count: assignedToMe.length },
                { id: 'blocked', label: 'Blocked & urgent', count: blockedOrUrgent.length },
                { id: 'all', label: 'All issues', count: issues.length },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    activeTab === t.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{t.label}</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {t.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {tabItems.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-center text-sm text-slate-500">
              No matching issues in this view.
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {tabItems.slice(0, 12).map((issue) => {
                const type = (issue.issue_type || 'story').toLowerCase();
                return (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => onSelectIssue && onSelectIssue(issue)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {type === 'task' ? (
                        <CheckSquare className="w-4 h-4 text-blue-500 shrink-0" />
                      ) : type === 'bug' ? (
                        <Bug className="w-4 h-4 text-red-500 shrink-0" />
                      ) : (
                        <Bookmark className="w-4 h-4 text-emerald-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {issue.title}
                        </p>
                        <p className="text-xs text-slate-500 font-mono truncate">
                          {issue.key} · {getStatusName(issue.status_id)} · {issue.story_points || 0} SP
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {Boolean(issue.is_blocked) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-medium">
                          <AlertCircle className="w-3 h-3" />
                          <span>Blocked</span>
                        </span>
                      )}
                      <Avatar name={issue.assignee || 'Unassigned'} size="xs" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Confluence Docs */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-base font-semibold text-slate-900 dark:text-white">
              Recent Confluence pages
            </h2>
            <button
              type="button"
              onClick={() => setActiveView('confluence')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <span>Open Confluence</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentPages.map((pg) => (
              <button
                key={pg.id}
                type="button"
                onClick={() => onOpenConfluencePage && onOpenConfluencePage(pg.id)}
                className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 text-left flex flex-col gap-2 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                  <FileText className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-medium truncate text-slate-500">{pg.space_name}</span>
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-white line-clamp-2">
                  {pg.title}
                </p>
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
