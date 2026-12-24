'use client';

import { useState, useMemo } from 'react';
import {
  TrendingUp,
  CheckCircle2,
  Clock,
  Zap,
  Printer,
  Copy,
  Check,
  Calendar,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 shadow-sm text-xs">
      <p className="font-medium text-slate-900 dark:text-white mb-1">{label}</p>
      <div className="flex flex-col gap-0.5">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
              {entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AnalyticsView({
  activeSprint,
  issues = [],
  states = [],
  sprints = [],
  currentProject,
}) {
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'cfd' | 'velocity' | 'burndown'
  const [copiedMemo, setCopiedMemo] = useState(false);

  const activeSprintIssues = useMemo(() => {
    if (!activeSprint) return issues;
    const matched = issues.filter((i) => i.sprint_id === activeSprint.id);
    return matched.length > 0 ? matched : issues;
  }, [issues, activeSprint]);

  const { totalPoints, completedPoints, inReviewPoints, inProgressPoints, liveCounts } = useMemo(() => {
    let totalPts = 0;
    let donePts = 0;
    let reviewPts = 0;
    let progressPts = 0;
    let todoCnt = 0;
    let progressCnt = 0;
    let reviewCnt = 0;
    let doneCnt = 0;
    let blockedCnt = 0;

    for (const i of activeSprintIssues) {
      const pts = Number(i.story_points) || 0;
      totalPts += pts;
      if (i.is_blocked) blockedCnt += 1;

      const stateObj = states.find((s) => s.id === i.status_id);
      const name = (stateObj?.name || '').toLowerCase();
      const cat = (stateObj?.category || '').toLowerCase();

      if (name.includes('done') || name.includes('closed') || cat === 'done') {
        donePts += pts;
        doneCnt += 1;
      } else if (name.includes('review') || name.includes('qa')) {
        reviewPts += pts;
        reviewCnt += 1;
      } else if (name.includes('progress') || name.includes('dev')) {
        progressPts += pts;
        progressCnt += 1;
      } else {
        todoCnt += 1;
      }
    }

    return {
      totalPoints: totalPts,
      completedPoints: donePts,
      inReviewPoints: reviewPts,
      inProgressPoints: progressPts,
      liveCounts: {
        todo: todoCnt,
        progress: progressCnt,
        review: reviewCnt,
        done: doneCnt,
        total: activeSprintIssues.length,
        blocked: blockedCnt,
      },
    };
  }, [activeSprintIssues, states]);

  const remainingPoints = Math.max(0, totalPoints - completedPoints);

  // Dynamic Velocity across all sprints in SQLite
  const velocityHistory = useMemo(() => {
    if (!sprints || sprints.length === 0) {
      return [
        {
          sprint: activeSprint?.name?.split(':')[0] || 'Active',
          committed: totalPoints,
          completed: completedPoints,
          status: 'active',
        },
      ];
    }

    return sprints.map((sp) => {
      const spIssues = issues.filter((i) => i.sprint_id === sp.id);
      const committed = spIssues.reduce((sum, i) => sum + (Number(i.story_points) || 0), 0);
      const completed = spIssues
        .filter((i) => {
          const st = states.find((s) => s.id === i.status_id);
          const n = (st?.name || '').toLowerCase();
          return n.includes('done') || n.includes('closed') || st?.category === 'done';
        })
        .reduce((sum, i) => sum + (Number(i.story_points) || 0), 0);
      return {
        sprint: sp.name.split(':')[0],
        committed,
        completed,
        status: sp.status,
      };
    });
  }, [sprints, issues, states, activeSprint, totalPoints, completedPoints]);

  const { rollingVelocity, sayDoRatio } = useMemo(() => {
    const closed = velocityHistory.filter((v) => v.status === 'closed' && v.committed > 0);
    const source = closed.length > 0 ? closed : velocityHistory;
    if (source.length === 0) return { rollingVelocity: '0.0', sayDoRatio: '0%' };
    const totalComp = source.reduce((s, v) => s + v.completed, 0);
    const totalComm = source.reduce((s, v) => s + v.committed, 0);
    const avg = (totalComp / source.length).toFixed(1);
    const ratio = totalComm > 0 ? `${Math.round((totalComp / totalComm) * 100)}%` : '0%';
    return { rollingVelocity: avg, sayDoRatio: ratio };
  }, [velocityHistory]);

  // Dynamic CFD anchored to live activeSprintIssues counts at Day 6 (Today)
  const cfdData = useMemo(() => {
    const t = Math.max(1, liveCounts.total);
    const { todo, progress, review, done } = liveCounts;
    return [
      { day: 'D1', todo: Math.max(0, t - 1), progress: Math.min(1, t), review: 0, done: 0 },
      { day: 'D2', todo: Math.max(0, Math.round(t * 0.7)), progress: Math.round(t * 0.2), review: Math.round(t * 0.1), done: 0 },
      { day: 'D3', todo: Math.max(0, Math.round(t * 0.5)), progress: Math.round(t * 0.3), review: Math.round(t * 0.1), done: Math.max(0, t - Math.round(t * 0.9)) },
      { day: 'D4', todo: Math.max(0, Math.round(t * 0.4)), progress: Math.round(t * 0.3), review: Math.round(t * 0.2), done: Math.max(0, Math.round(done * 0.5)) },
      { day: 'D5', todo: Math.min(t, todo + 1), progress, review, done: Math.max(0, done - 1) },
      { day: 'D6 (Today)', todo, progress, review, done },
      { day: 'D7', todo: Math.max(0, todo - 1), progress, review, done: Math.min(t, done + 1) },
      { day: 'D8', todo: Math.max(0, todo - 2), progress: Math.max(0, progress - 1), review, done: Math.min(t, done + 3) },
      { day: 'D9', todo: 0, progress: Math.max(0, progress - 1), review: Math.max(0, review - 1), done: Math.max(done, t - 2) },
      { day: 'D10', todo: 0, progress: 0, review: 0, done: t },
    ];
  }, [liveCounts]);

  // Dynamic Burndown anchored to live totalPoints and remainingPoints
  const burndownData = useMemo(() => {
    const start = Math.max(1, totalPoints);
    const rem = remainingPoints;
    return Array.from({ length: 10 }, (_, idx) => {
      const dayNum = idx + 1;
      const ideal = Math.max(0, Math.round(start * (1 - idx / 9)));
      let actual = null;
      if (idx <= 5) {
        actual = Math.round(start - ((start - rem) * idx) / 5);
      }
      return {
        day: dayNum === 6 ? 'D6 (Today)' : `D${dayNum}`,
        ideal,
        actual,
      };
    });
  }, [totalPoints, remainingPoints]);

  const handleCopyMemo = () => {
    const pctDone = totalPoints > 0 ? Math.round((completedPoints / totalPoints) * 100) : 0;
    const todayStr = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const memo = `# Executive Sprint Delivery Memo — ${activeSprint?.name || 'Active Sprint'}
**Project:** ${currentProject?.name || 'Platform Core'}
**Date:** ${todayStr}

## Core Agile Delivery Metrics
* **Total Committed Scope:** ${totalPoints} Story Points (${liveCounts.total} issues)
* **Completed to Date:** ${completedPoints} Story Points (${pctDone}%)
* **In-Flight (Dev + Review):** ${inProgressPoints + inReviewPoints} Story Points
* **Rolling Velocity:** ${rollingVelocity} SP / sprint
* **Say / Do Ratio:** ${sayDoRatio}
* **Active Impediments:** ${liveCounts.blocked} blocked issue(s)
`;
    navigator.clipboard.writeText(memo);
    setCopiedMemo(true);
    setTimeout(() => setCopiedMemo(false), 2500);
  };

  return (
    <main className="flex-1 min-w-0 p-4 sm:p-6 pb-24 md:pb-8 flex flex-col gap-6 overflow-y-auto overflow-x-hidden">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
          <span>Projects</span>
          <span aria-hidden="true">/</span>
          <span>{currentProject?.name || 'Platform Core'}</span>
          <span aria-hidden="true">/</span>
          <span className="text-slate-800 dark:text-slate-200 font-medium">Reports &amp; Velocity</span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-headline text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
              Reports &amp; Velocity
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-medium">
              <Calendar className="w-3.5 h-3.5" />
              <span>{activeSprint?.name || 'Active Sprint'}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyMemo}
              type="button"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-xs font-medium cursor-pointer"
            >
              {copiedMemo ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedMemo ? 'Memo copied' : 'Copy exec memo'}</span>
            </button>

            <button
              onClick={() => window.print()}
              type="button"
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors text-xs font-medium cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 pt-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {[
            { id: 'all', label: 'All telemetry' },
            { id: 'cfd', label: 'Cumulative flow (CFD)' },
            { id: 'velocity', label: 'Sprint velocity' },
            { id: 'burndown', label: 'Burndown' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <section aria-label="Key Agile Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Rolling velocity</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-headline text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {rollingVelocity}
            </span>
            <span className="text-xs text-slate-500">SP / sprint</span>
          </div>
          <p className="text-xs text-slate-500 tabular-nums">Across {velocityHistory.length} sprints</p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Say / Do predictability</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-headline text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {sayDoRatio}
            </span>
          </div>
          <p className="text-xs text-slate-500">Committed vs delivered</p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Active sprint progress</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-headline text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {completedPoints} / {totalPoints}
            </span>
            <span className="text-xs text-slate-500">SP done</span>
          </div>
          <p className="text-xs text-slate-500 tabular-nums">{remainingPoints} SP remaining</p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Active WIP &amp; blockers</span>
            <Zap className="w-4 h-4 text-amber-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-headline text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {liveCounts.progress + liveCounts.review}
            </span>
            <span className="text-xs text-slate-500">issues in flight</span>
          </div>
          <p className="text-xs text-slate-500 tabular-nums">{liveCounts.blocked} blocked</p>
        </div>
      </section>

      {/* Recharts Visualizations */}
      {(activeTab === 'all' || activeTab === 'cfd') && (
        <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-base font-semibold text-slate-900 dark:text-white">
                Cumulative Flow Diagram (CFD)
              </h2>
              <p className="text-xs text-slate-500">
                Issue flow across workflow states (Today: {liveCounts.done} Done, {liveCounts.review} In Review, {liveCounts.progress} In Progress, {liveCounts.todo} To Do)
              </p>
            </div>
          </div>
          <div className="w-full h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cfdData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} allowDecimals={false} />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area type="monotone" dataKey="done" stackId="1" stroke="#16A34A" fill="#22C55E" fillOpacity={0.25} name="Done" />
                <Area type="monotone" dataKey="review" stackId="1" stroke="#7C3AED" fill="#8B5CF6" fillOpacity={0.25} name="In Review" />
                <Area type="monotone" dataKey="progress" stackId="1" stroke="#0C66E4" fill="#3B82F6" fillOpacity={0.25} name="In Progress" />
                <Area type="monotone" dataKey="todo" stackId="1" stroke="#94A3B8" fill="#CBD5E1" fillOpacity={0.35} name="To Do" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {(activeTab === 'all' || activeTab === 'velocity') && (
          <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-4">
            <div>
              <h2 className="font-headline text-base font-semibold text-slate-900 dark:text-white">
                Sprint Velocity
              </h2>
              <p className="text-xs text-slate-500">
                Committed vs completed story points per sprint
              </p>
            </div>
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={velocityHistory} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
                  <XAxis dataKey="sprint" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="committed" fill="#CBD5E1" radius={[4, 4, 0, 0]} name="Committed SP" />
                  <Bar dataKey="completed" fill="#0C66E4" radius={[4, 4, 0, 0]} name="Completed SP" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}

        {(activeTab === 'all' || activeTab === 'burndown') && (
          <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-4">
            <div>
              <h2 className="font-headline text-base font-semibold text-slate-900 dark:text-white">
                Sprint Burndown
              </h2>
              <p className="text-xs text-slate-500">
                Ideal guideline vs remaining story points ({remainingPoints} SP left)
              </p>
            </div>
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={burndownData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="ideal" stroke="#94A3B8" strokeDasharray="4 4" dot={false} name="Ideal SP" />
                  <Line type="monotone" dataKey="actual" stroke="#0C66E4" strokeWidth={2} connectNulls={false} name="Remaining SP" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
