'use client';

import { useState, useEffect } from 'react';
import { Rocket, GitMerge } from 'lucide-react';
import { toast } from 'sonner';
import Avatar from './Avatar';

export default function CodeDeploymentsView({
  currentProject,
  currentUser,
  onSelectIssue,
}) {
  const [deployments, setDeployments] = useState([]);
  const [pullRequests, setPullRequests] = useState([]);
  const [promoting, setPromoting] = useState(false);

  useEffect(() => {
    fetch('/api/deployments')
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setDeployments(d.deployments || []);
          setPullRequests(d.pullRequests || []);
        }
      });
  }, []);

  const handlePromote = async () => {
    setPromoting(true);
    try {
      const res = await fetch('/api/deployments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'promote_production',
          deployed_by: currentUser?.name || 'Balaji Palani',
        }),
      });
      const d = await res.json();
      if (d.success && d.deployments) {
        setDeployments(d.deployments);
        toast.success('Staging promoted to Production');
      }
    } catch {
      toast.error('Failed to promote deployment');
    } finally {
      setPromoting(false);
    }
  };

  const handleMergePr = async (pr) => {
    try {
      const res = await fetch('/api/deployments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'merge_pr', id: pr.id }),
      });
      const d = await res.json();
      if (d.success && d.pullRequests) {
        setPullRequests(d.pullRequests);
        toast.success(`Merged PR #${pr.pr_number}`);
      }
    } catch {
      toast.error('Failed to merge PR');
    }
  };

  return (
    <div className="flex-1 min-w-0 p-gutter-xl flex flex-col gap-gutter-xl select-none overflow-y-auto">
      <div className="flex flex-col gap-gutter-xs">
        <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface-variant">
          <span>Projects</span>
          <span aria-hidden="true">/</span>
          <span>{currentProject?.name || 'Platform Core'}</span>
          <span aria-hidden="true">/</span>
          <span className="text-light-on-surface font-medium">Code &amp; deployments</span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold tracking-tight">
            Code &amp; deployments
          </h1>
          <div className="flex items-center gap-2">
            <span className="px-gutter-md py-1 rounded-md bg-status-done-bg text-light-on-surface text-xs font-medium">
              GitHub connected · {pullRequests.length} open PRs
            </span>
            <button
              type="button"
              onClick={handlePromote}
              disabled={promoting}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>{promoting ? 'Promoting...' : 'Promote staging to prod'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Deployment Environments Strip */}
      <section aria-label="Deployment environments" className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        {deployments.map((dep) => (
          <article key={dep.id} className="p-gutter-lg rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-light-on-surface-variant">{dep.environment}</span>
              <span className="px-gutter-sm py-0.5 rounded-md bg-status-done-bg text-light-on-surface text-xs font-medium">
                {dep.status}
              </span>
            </div>
            <p className="font-mono text-mono-md text-light-on-surface mt-1 font-medium tabular-nums">
              {dep.version} · {dep.region}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {dep.deployed_at} by {dep.deployed_by}
            </p>
          </article>
        ))}
      </section>

      {/* Linked Pull Requests Table */}
      <section aria-label="Open pull requests" className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-x-auto">
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
          <h2 className="font-title text-title-md text-light-on-surface font-semibold tabular-nums">
            Open pull requests ({pullRequests.length})
          </h2>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            layyzee/apex-agile
          </span>
        </header>
        {pullRequests.length === 0 ? (
          <div className="p-8 text-center text-sm text-light-on-surface-variant">
            All pull requests have been merged.
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-light-outline-variant">
                <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">PR</th>
                <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Linked issue</th>
                <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Author</th>
                <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">CI checks</th>
                <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Updated</th>
                <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {pullRequests.map((pr) => (
                <tr key={pr.id} className="hover:bg-light-surface-container-low/40 transition-colors">
                  <td className="px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant mr-2 tabular-nums">#{pr.pr_number}</span>
                    {pr.branch}
                  </td>
                  <td className="px-gutter-lg py-gutter-md font-mono text-mono-sm text-light-primary font-medium">
                    <button
                      onClick={() => onSelectIssue && onSelectIssue({ key: pr.issue_key })}
                      className="hover:underline cursor-pointer"
                    >
                      {pr.issue_key}
                    </button>
                  </td>
                  <td className="px-gutter-lg py-gutter-md">
                    <div className="flex items-center gap-2">
                      <Avatar name={pr.author} size="xs" />
                      <span className="font-body text-body-sm text-light-on-surface">{pr.author}</span>
                    </div>
                  </td>
                  <td className="px-gutter-lg py-gutter-md">
                    <span className="px-gutter-sm py-0.5 rounded-md bg-status-done-bg text-light-on-surface text-xs font-medium">
                      {pr.status_label}
                    </span>
                  </td>
                  <td className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                    {pr.updated_label}
                  </td>
                  <td className="px-gutter-lg py-gutter-md text-right">
                    <button
                      type="button"
                      onClick={() => handleMergePr(pr)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-light-outline-variant text-xs font-medium hover:bg-light-surface-container cursor-pointer"
                    >
                      <GitMerge className="w-3.5 h-3.5" />
                      <span>Merge</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
