'use client';

import { useState, useEffect } from 'react';
import { Inbox, AlertTriangle, Flame, UserX, CheckCircle2, Plus } from 'lucide-react';
import { toast } from 'sonner';

function getStatusBadgeClass(status = '') {
  const s = status.toLowerCase();
  if (s === 'resolved') return 'bg-status-done-bg text-light-on-surface';
  if (s === 'pending approval') return 'bg-status-warning-bg text-light-on-surface';
  if (s === 'waiting on customer') return 'bg-light-surface-container text-light-on-surface-variant';
  return 'bg-status-progress-bg text-light-on-surface';
}

export default function ServiceDeskView({ setActiveView }) {
  const [activeQueue, setActiveQueue] = useState('all');
  const [requests, setRequests] = useState([]);
  const [selectedKey, setSelectedKey] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replySent, setReplySent] = useState(false);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');

  useEffect(() => {
    fetch('/api/service-desk')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.requests) {
          setRequests(d.requests);
          if (d.requests.length > 0) setSelectedKey(d.requests[0].key);
        }
      });
  }, []);

  const selectedRequest = requests.find((r) => r.key === selectedKey) || requests[0];
  const urgentCount = requests.filter((r) => r.sla_urgent).length;
  const incidentCount = requests.filter((r) => r.category === 'incidents').length;
  const unassignedCount = requests.filter((r) => r.category === 'unassigned').length;

  const filteredRequests = requests.filter((r) => {
    if (activeQueue === 'all') return true;
    if (activeQueue === 'unassigned') return r.category === 'unassigned';
    if (activeQueue === 'sla-risk') return Boolean(r.sla_urgent);
    if (activeQueue === 'incidents') return r.category === 'incidents';
    return true;
  });

  const handleUpdateStatus = async (reqItem, nextStatus) => {
    try {
      const res = await fetch('/api/service-desk', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: reqItem.id, status: nextStatus }),
      });
      const d = await res.json();
      if (d.success && d.request) {
        setRequests((prev) => prev.map((r) => (r.id === d.request.id ? d.request : r)));
        toast.success(`${d.request.key} marked ${nextStatus}`);
      }
    } catch {
      toast.error('Failed to update status');
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedRequest) return;
    try {
      const res = await fetch('/api/service-desk', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedRequest.id, reply_note: replyText.trim() }),
      });
      const d = await res.json();
      if (d.success && d.request) {
        setRequests((prev) => prev.map((r) => (r.id === d.request.id ? d.request : r)));
        setReplyText('');
        setReplySent(true);
        setTimeout(() => setReplySent(false), 2500);
      }
    } catch {
      toast.error('Failed to save reply');
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const res = await fetch('/api/service-desk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newTitle.trim(), description: newDesc.trim() }),
      });
      const d = await res.json();
      if (d.success && d.request) {
        setRequests((prev) => [d.request, ...prev]);
        setSelectedKey(d.request.key);
        setNewTitle('');
        setNewDesc('');
        setIsNewOpen(false);
        toast.success(`Created ${d.request.key}`);
      }
    } catch {
      toast.error('Failed to create request');
    }
  };

  return (
    <div className="flex-1 min-w-0 p-gutter-xl flex flex-col gap-gutter-lg select-none overflow-y-auto">
      <div className="flex flex-col gap-gutter-xs">
        <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface-variant">
          <span onClick={() => setActiveView && setActiveView('projects')} className="hover:text-light-on-surface cursor-pointer">
            Projects
          </span>
          <span aria-hidden="true">/</span>
          <span>IT Service Desk</span>
          <span aria-hidden="true">/</span>
          <span className="text-light-on-surface font-medium">All open queue</span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold tracking-tight">
            All open requests
          </h1>
          <div className="flex items-center gap-2">
            <span className="px-gutter-md py-1 rounded-md bg-light-error-container text-light-on-error-container font-label text-label-md font-medium tabular-nums">
              {urgentCount} SLAs breaching within 1h
            </span>
            <button
              type="button"
              onClick={() => setIsNewOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New request</span>
            </button>
          </div>
        </div>
      </div>

      {isNewOpen && (
        <form onSubmit={handleCreateRequest} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-2.5 max-w-xl">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Request summary (e.g. Provision staging VPN access)"
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:border-blue-500"
          />
          <textarea
            rows={2}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Details..."
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:border-blue-500"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setIsNewOpen(false)} className="px-3 py-1 text-xs text-slate-500 cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer">
              Submit request
            </button>
          </div>
        </form>
      )}

      {/* Queue Filter Bar */}
      <div className="flex flex-wrap items-center gap-gutter-xs">
        {[
          { id: 'all', label: `All open (${requests.length})`, icon: Inbox, iconClass: '' },
          { id: 'sla-risk', label: `SLA at risk (${urgentCount})`, icon: AlertTriangle, iconClass: 'text-amber-500' },
          { id: 'incidents', label: `Incidents (${incidentCount})`, icon: Flame, iconClass: 'text-red-500' },
          { id: 'unassigned', label: `Unassigned (${unassignedCount})`, icon: UserX, iconClass: '' },
        ].map((q) => {
          const Icon = q.icon;
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => setActiveQueue(q.id)}
              className={`flex items-center gap-2 px-gutter-md py-1.5 rounded-lg font-label text-label-md transition-colors cursor-pointer ${
                activeQueue === q.id
                  ? 'bg-status-progress-bg text-light-primary font-semibold'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container'
              }`}
            >
              <Icon className={`w-4 h-4 ${q.iconClass}`} />
              <span className="tabular-nums">{q.label}</span>
            </button>
          );
        })}
      </div>

      {/* Split View */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        <div className="xl:col-span-7 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                <th className="px-gutter-md py-gutter-sm text-xs font-medium text-light-on-surface-variant">Key</th>
                <th className="px-gutter-md py-gutter-sm text-xs font-medium text-light-on-surface-variant">Request</th>
                <th className="px-gutter-md py-gutter-sm text-xs font-medium text-light-on-surface-variant">Reporter</th>
                <th className="px-gutter-md py-gutter-sm text-xs font-medium text-light-on-surface-variant">SLA</th>
                <th className="px-gutter-md py-gutter-sm text-xs font-medium text-light-on-surface-variant">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredRequests.map((r) => {
                const isSelected = r.key === selectedKey;
                return (
                  <tr
                    key={r.key}
                    onClick={() => setSelectedKey(r.key)}
                    className={`transition-colors cursor-pointer ${
                      isSelected ? 'bg-status-progress-bg/40' : 'hover:bg-light-surface-container-low'
                    }`}
                  >
                    <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-primary whitespace-nowrap tabular-nums font-medium">
                      {r.key}
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface">
                      {r.title}
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant whitespace-nowrap">
                      {r.reporter}
                    </td>
                    <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                      <span
                        className={`px-gutter-sm py-0.5 rounded-md font-mono text-mono-sm tabular-nums font-medium ${
                          r.sla_urgent
                            ? 'bg-light-error-container text-light-on-error-container'
                            : 'bg-light-surface-container text-light-on-surface-variant'
                        }`}
                      >
                        {r.sla}
                      </span>
                    </td>
                    <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                      <span className={`px-gutter-sm py-0.5 rounded-md text-xs font-medium ${getStatusBadgeClass(r.status)}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {selectedRequest && (
          <div className="xl:col-span-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-light-primary font-semibold">
                {selectedRequest.key}
              </span>
              <select
                value={selectedRequest.status}
                onChange={(e) => handleUpdateStatus(selectedRequest, e.target.value)}
                className="px-2 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-xs font-medium cursor-pointer"
              >
                <option value="Investigating">Investigating</option>
                <option value="In progress">In progress</option>
                <option value="Pending approval">Pending approval</option>
                <option value="Waiting on customer">Waiting on customer</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            <h2 className="font-headline text-title-lg text-light-on-surface font-semibold">
              {selectedRequest.title}
            </h2>

            <div className="p-gutter-sm rounded-lg bg-light-surface-container-low text-xs text-light-on-surface-variant flex items-center justify-between">
              <span>Reporter: <strong className="text-light-on-surface">{selectedRequest.reporter}</strong></span>
              <span>{selectedRequest.reporter_email}</span>
            </div>

            <div className="text-sm text-light-on-surface-variant leading-relaxed">
              {selectedRequest.description}
            </div>

            {selectedRequest.reply_note && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium text-slate-800 dark:text-slate-200">Last reply: </span>
                {selectedRequest.reply_note}
              </div>
            )}

            <form onSubmit={handleSendReply} className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant">
              <label className="text-xs font-medium text-light-on-surface-variant">
                Customer reply &amp; internal note
              </label>
              <textarea
                rows={3}
                placeholder="Type response to reporter..."
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-sm text-light-on-surface focus:outline-none focus:border-light-primary resize-none"
              />
              <div className="flex items-center justify-between">
                {replySent ? (
                  <span className="text-xs font-medium flex items-center gap-1.5 text-emerald-600">
                    <CheckCircle2 className="w-4 h-4" />
                    Reply saved
                  </span>
                ) : <span />}
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Send response
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
