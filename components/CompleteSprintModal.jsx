'use client';

import { useState, useMemo } from 'react';
import { X, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';

export default function CompleteSprintModal({
  isOpen,
  onClose,
  activeSprint,
  issues = [],
  states = [],
  sprints = [],
  onConfirmComplete,
}) {
  const futureSprints = useMemo(
    () => sprints.filter((s) => s.status === 'future' && s.id !== activeSprint?.id),
    [sprints, activeSprint]
  );

  const [destination, setDestination] = useState(
    futureSprints[0]?.id || 'create_new'
  );
  const [submitting, setSubmitting] = useState(false);

  const { doneCount, donePoints, openCount, openPoints } = useMemo(() => {
    let dCnt = 0;
    let dPts = 0;
    let oCnt = 0;
    let oPts = 0;
    for (const iss of issues) {
      const st = states.find((s) => s.id === iss.status_id);
      const isDone = st?.category === 'done' || (st?.name || '').toLowerCase().includes('done');
      const pts = Number(iss.story_points) || 0;
      if (isDone) {
        dCnt += 1;
        dPts += pts;
      } else {
        oCnt += 1;
        oPts += pts;
      }
    }
    return { doneCount: dCnt, donePoints: dPts, openCount: oCnt, openPoints: oPts };
  }, [issues, states]);

  if (!isOpen || !activeSprint) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onConfirmComplete(activeSprint.id, destination);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-headline text-lg font-semibold text-slate-900 dark:text-white">
              Complete {activeSprint.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review sprint summary and choose where open issues move next.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50">
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Completed</span>
            </div>
            <p className="font-headline text-xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
              {doneCount} issues
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">{donePoints} SP</p>
          </div>

          <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50">
            <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 text-xs font-medium">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Open / Rollover</span>
            </div>
            <p className="font-headline text-xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
              {openCount} issues
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">{openPoints} SP</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {openCount > 0 && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Move {openCount} open issue{openCount === 1 ? '' : 's'} to
              </label>
              <select
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {futureSprints.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name} (Planned sprint)
                  </option>
                ))}
                <option value="create_new">Create a new sprint and roll over</option>
                <option value="backlog">Product backlog</option>
              </select>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
            >
              <span>{submitting ? 'Completing...' : 'Complete sprint'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
