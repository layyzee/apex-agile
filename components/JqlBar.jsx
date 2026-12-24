'use client';

import { useState, useEffect } from 'react';
import { Search, Filter, X, Sparkles, Bookmark, Check } from 'lucide-react';

export default function JqlBar({
  jqlQuery,
  setJqlQuery,
  matchingCount,
  totalCount,
}) {
  const [inputVal, setInputVal] = useState(jqlQuery || '');
  const [activePreset, setActivePreset] = useState(null);

  const presets = [
    { id: 'p1_bugs', label: 'P1 Critical Bugs', query: "type = 'bug' AND priority = 'critical'" },
    { id: 'blockers', label: 'Active Impediments', query: 'blocked = true' },
    { id: 'heavy_spikes', label: 'Heavy Sizing (>= 8 pts)', query: 'points >= 8' },
    { id: 'missing_ac', label: 'Missing DoR / AC', query: 'ac = false' },
  ];

  const handleApplyPreset = (preset) => {
    if (activePreset === preset.id) {
      setActivePreset(null);
      setInputVal('');
      setJqlQuery('');
    } else {
      setActivePreset(preset.id);
      setInputVal(preset.query);
      setJqlQuery(preset.query);
    }
  };

  const handleClear = () => {
    setInputVal('');
    setJqlQuery('');
    setActivePreset(null);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      setJqlQuery(inputVal.trim());
    } else if (e.key === 'Escape') {
      handleClear();
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
      {/* JQL Search Input */}
      <div className="flex items-center gap-2 flex-1 min-w-[280px] max-w-2xl">
        <div className="relative w-full flex items-center">
          <span className="absolute left-2.5 text-[11px] font-mono font-semibold text-blue-600 dark:text-blue-400 select-none">
            JQL
          </span>
          <input
            type="text"
            value={inputVal}
            onChange={(e) => {
              setInputVal(e.target.value);
              setJqlQuery(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            placeholder="e.g. status = 'Done' AND points >= 5 AND priority = 'critical'"
            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 focus:border-blue-500 rounded-lg pl-10 pr-8 py-1.5 text-xs text-slate-900 dark:text-slate-100 font-mono placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none transition-colors"
          />
          {inputVal && (
            <button
              onClick={handleClear}
              className="absolute right-2 p-1 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Results Counter */}
        {inputVal && (
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
            {matchingCount} / {totalCount} matching
          </span>
        )}
      </div>

      {/* Preset Filter Chips */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mr-1 hidden sm:inline">Presets:</span>
        {presets.map((p) => {
          const isActive = activePreset === p.id;
          return (
            <button
              key={p.id}
              onClick={() => handleApplyPreset(p)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-mono transition-colors border cursor-pointer ${
                isActive
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-700 font-medium'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
