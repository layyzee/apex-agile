'use client';

import { useState, useEffect } from 'react';
import { ThumbsUp, Plus, Trash2, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

const COLUMNS = [
  { key: 'went_well', title: 'What went well', dot: 'bg-emerald-500' },
  { key: 'improve', title: 'To improve', dot: 'bg-amber-500' },
  { key: 'action', title: 'Action items', dot: 'bg-blue-500' },
];

export default function RetroBoard({
  currentProject,
  activeSprint,
  currentUser,
  onIssueCreated,
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inputs, setInputs] = useState({ went_well: '', improve: '', action: '' });

  useEffect(() => {
    fetch('/api/retro')
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setItems(d.items || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleAdd = async (e, colKey) => {
    e.preventDefault();
    const text = (inputs[colKey] || '').trim();
    if (!text) return;
    setInputs((prev) => ({ ...prev, [colKey]: '' }));
    try {
      const res = await fetch('/api/retro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          column_key: colKey,
          content: text,
          author_name: currentUser?.name || 'Balaji Palani',
          sprint_name: activeSprint?.name || 'PLAT Sprint 42',
        }),
      });
      const d = await res.json();
      if (d.success && d.item) {
        setItems((prev) => [...prev, d.item]);
      }
    } catch {
      toast.error('Failed to add retro card');
    }
  };

  const handleUpvote = async (id) => {
    try {
      const res = await fetch('/api/retro', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'upvote' }),
      });
      const d = await res.json();
      if (d.success && d.item) {
        setItems((prev) => prev.map((it) => (it.id === id ? d.item : it)));
      }
    } catch {
      toast.error('Failed to vote');
    }
  };

  const handleDelete = async (id) => {
    try {
      const res = await fetch(`/api/retro?id=${id}`, { method: 'DELETE' });
      const d = await res.json();
      if (d.success) {
        setItems((prev) => prev.filter((it) => it.id !== id));
      }
    } catch {
      toast.error('Failed to delete card');
    }
  };

  const handleConvertToIssue = async (item) => {
    if (item.converted_issue_key) return;
    try {
      const res = await fetch('/api/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: currentProject?.id || 'proj-plat',
          sprint_id: activeSprint?.id || null,
          issue_type: 'task',
          title: item.content,
          description: `Created from ${item.sprint_name} Retrospective (authored by ${item.author_name}).`,
          priority: 'medium',
          story_points: 2,
          assignee: currentUser?.name || 'Balaji Palani',
        }),
      });
      const data = await res.json();
      if (data.success && data.issue) {
        const patchRes = await fetch('/api/retro', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id, converted_issue_key: data.issue.key }),
        });
        const patchData = await patchRes.json();
        if (patchData.success && patchData.item) {
          setItems((prev) => prev.map((it) => (it.id === item.id ? patchData.item : it)));
        }
        if (onIssueCreated) onIssueCreated(data.issue);
        toast.success(`Created Jira issue ${data.issue.key}`);
      }
    } catch {
      toast.error('Failed to convert to Jira issue');
    }
  };

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Sprint retrospective board
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {activeSprint?.name || 'PLAT Sprint 42'} · Vote on items or convert actions into Jira issues
          </p>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">Loading retrospective board...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          {COLUMNS.map((col) => {
            const colItems = items.filter((i) => i.column_key === col.key);
            return (
              <div
                key={col.key}
                className="rounded-xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {col.title}
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {colItems.length}
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {colItems.map((it) => (
                    <div
                      key={it.id}
                      className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-2.5"
                    >
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-snug">
                        {it.content}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleUpvote(it.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span>{it.votes}</span>
                          </button>
                          <span className="text-[11px] text-slate-500 truncate max-w-[90px]">
                            {it.author_name}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {it.converted_issue_key ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-medium">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{it.converted_issue_key}</span>
                            </span>
                          ) : (
                            col.key === 'action' && (
                              <button
                                type="button"
                                onClick={() => handleConvertToIssue(it)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 text-[11px] font-medium hover:bg-blue-100 cursor-pointer"
                              >
                                <span>To Jira</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(it.id)}
                            aria-label="Delete card"
                            className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={(e) => handleAdd(e, col.key)} className="flex gap-1.5 pt-1">
                  <input
                    type="text"
                    value={inputs[col.key]}
                    onChange={(e) => setInputs((prev) => ({ ...prev, [col.key]: e.target.value }))}
                    placeholder="Add card..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    aria-label={`Add to ${col.title}`}
                    className="px-2.5 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
