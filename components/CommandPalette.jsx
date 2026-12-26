'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { Search, ShieldAlert, FileText, Kanban } from 'lucide-react';

export default function CommandPalette({
  isOpen,
  onClose,
  issues = [],
  onSelectIssue,
  onOpenConfluencePage,
}) {
  const [query, setQuery] = useState('');
  const [pages, setPages] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);
  const lastFocusedRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      lastFocusedRef.current = document.activeElement;
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
      fetch('/api/pages')
        .then((r) => r.json())
        .then((d) => {
          if (d.success && d.pages) setPages(d.pages);
        })
        .catch(() => {});
    } else if (lastFocusedRef.current && typeof lastFocusedRef.current.focus === 'function') {
      lastFocusedRef.current.focus();
      lastFocusedRef.current = null;
    }
  }, [isOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matchedIssues = issues
      .filter((i) => {
        if (!q) return true;
        return (
          i.key.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          (i.assignee && i.assignee.toLowerCase().includes(q))
        );
      })
      .slice(0, 8)
      .map((i) => ({ kind: 'issue', id: i.id, item: i }));

    const matchedPages = pages
      .filter((p) => {
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          (p.space_name && p.space_name.toLowerCase().includes(q)) ||
          (p.content && p.content.toLowerCase().includes(q))
        );
      })
      .slice(0, 6)
      .map((p) => ({ kind: 'page', id: p.id, item: p }));

    return [...matchedIssues, ...matchedPages];
  }, [issues, pages, query]);

  const activateResult = (entry) => {
    if (!entry) return;
    if (entry.kind === 'issue' && onSelectIssue) {
      onSelectIssue(entry.item);
    } else if (entry.kind === 'page' && onOpenConfluencePage) {
      onOpenConfluencePage(entry.item.id);
    }
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % (results.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + results.length) % (results.length || 1));
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      activateResult(results[selectedIndex]);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-start justify-center pt-24 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-lg"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            aria-label="Search issues and pages"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search issues and pages"
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="text-[11px] font-mono bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
            Esc
          </kbd>
        </div>

        {/* Results List */}
        <div role="listbox" aria-label="Search results" className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 p-1.5">
          {results.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No matching issues or pages for &quot;{query}&quot;
            </div>
          ) : (
            results.map((entry, idx) => {
              const isSelected = selectedIndex === idx;
              if (entry.kind === 'issue') {
                const issue = entry.item;
                return (
                  <button
                    key={`iss-${issue.id}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => activateResult(entry)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-slate-900 dark:text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Kanban className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono text-xs text-blue-600 dark:text-blue-400 shrink-0">
                        {issue.key}
                      </span>
                      <span className="text-xs truncate">{issue.title}</span>
                      {issue.is_blocked === 1 && (
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      )}
                    </div>

                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      {issue.story_points || 0} SP
                    </span>
                  </button>
                );
              }

              const page = entry.item;
              return (
                <button
                  key={`pg-${page.id}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => activateResult(entry)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="text-xs font-medium truncate">{page.title}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0 truncate max-w-[140px]">
                    {page.space_name}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
