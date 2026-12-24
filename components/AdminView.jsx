'use client';

import { useState, useEffect } from 'react';
import { Download, X, UserPlus, ShieldCheck, Activity } from 'lucide-react';
import { toast } from 'sonner';
import Avatar from './Avatar';

export default function AdminView({
  projects = [],
  users = [],
  issues = [],
}) {
  const [members, setMembers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('Member');

  useEffect(() => {
    setMembers(
      users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role || 'Member',
        status: 'Active',
        capacity: u.capacity_points || 8,
      }))
    );
  }, [users]);

  useEffect(() => {
    fetch('/api/admin/logs')
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setLogs(d.logs || []);
      })
      .catch(() => {});
  }, []);

  const handleRoleChange = (id, newRole) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, role: newRole } : m))
    );
    toast.success(`Role updated to ${newRole}`);
  };

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    const namePart = inviteEmail.split('@')[0].replace(/[._-]/g, ' ');
    const capitalName = namePart
      .split(' ')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    try {
      const res = await fetch('/api/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: capitalName || 'New Member',
          email: inviteEmail.trim(),
          role: inviteRole,
          capacity_points: 8,
        }),
      });
      const data = await res.json();
      if (data.success && data.user) {
        setMembers((prev) => [
          ...prev,
          {
            id: data.user.id,
            name: data.user.name,
            email: data.user.email,
            role: data.user.role,
            status: 'Active',
            capacity: data.user.capacity_points || 8,
          },
        ]);
        toast.success(`Invited ${data.user.name}`);
      }
    } catch {
      toast.error('Failed to invite member');
    }
    setInviteEmail('');
    setIsInviteOpen(false);
  };

  const handleExportData = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      platform: 'Apex Agile Enterprise',
      projects,
      users: members,
      issues,
      auditLogs: logs,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `apex-agile-export-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 min-w-0 p-gutter-xl flex flex-col gap-gutter-xl select-none overflow-y-auto">
      <div className="flex flex-col gap-gutter-xs">
        <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface-variant">
          <span>Enterprise</span>
          <span aria-hidden="true">/</span>
          <span className="text-light-on-surface font-medium">Admin &amp; RBAC</span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold tracking-tight">
            Admin &amp; RBAC
          </h1>
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={handleExportData}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-light-on-surface text-xs font-medium hover:bg-light-surface-container transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => setIsInviteOpen(true)}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-medium transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Invite user</span>
            </button>
          </div>
        </div>
      </div>

      {/* Security & Policy Summary Strip */}
      <section aria-label="Security policies" className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        <div className="p-gutter-lg rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-light-on-surface-variant">Workspace members</p>
            <p className="font-headline text-title-lg text-light-on-surface font-semibold mt-0.5 tabular-nums">{members.length} active</p>
          </div>
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
        </div>
        <div className="p-gutter-lg rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-light-on-surface-variant">Tracked projects</p>
            <p className="font-headline text-title-lg text-light-on-surface font-semibold mt-0.5 tabular-nums">{projects.length} spaces</p>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-status-done-bg text-light-on-surface text-xs font-medium">SQLite</span>
        </div>
        <div className="p-gutter-lg rounded-xl bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-light-on-surface-variant">Audit events</p>
            <p className="font-headline text-title-lg text-light-on-surface font-semibold mt-0.5 tabular-nums">{logs.length} recent</p>
          </div>
          <Activity className="w-5 h-5 text-blue-600" />
        </div>
      </section>

      {/* Members & RBAC Table */}
      <section aria-label="Members and permissions" className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-x-auto">
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
          <h2 className="font-title text-title-md text-light-on-surface font-semibold tabular-nums">
            Members &amp; roles ({members.length})
          </h2>
        </header>
        <table className="w-full text-left border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
              <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Member</th>
              <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Email</th>
              <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Role</th>
              <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Capacity</th>
              <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {members.map((m) => (
              <tr key={m.id} className="hover:bg-light-surface-container-low/40 transition-colors">
                <td className="px-gutter-lg py-gutter-md">
                  <div className="flex items-center gap-2">
                    <Avatar name={m.name} size="sm" />
                    <span className="font-title text-title-sm text-light-on-surface font-medium">{m.name}</span>
                  </div>
                </td>
                <td className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                  {m.email}
                </td>
                <td className="px-gutter-lg py-gutter-md">
                  <select
                    aria-label={`Role for ${m.name}`}
                    value={m.role}
                    onChange={(e) => handleRoleChange(m.id, e.target.value)}
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant text-xs text-light-on-surface py-1 px-2 focus:outline-none focus:border-light-primary cursor-pointer"
                  >
                    <option value={m.role}>{m.role}</option>
                    <option value="Org Admin">Org Admin</option>
                    <option value="Project Admin">Project Admin</option>
                    <option value="Member">Member</option>
                    <option value="Viewer">Viewer</option>
                  </select>
                </td>
                <td className="px-gutter-lg py-gutter-md font-mono text-xs tabular-nums text-light-on-surface-variant">
                  {m.capacity} SP
                </td>
                <td className="px-gutter-lg py-gutter-md">
                  <span className="px-gutter-sm py-0.5 rounded-md bg-status-done-bg text-light-on-surface text-xs font-medium">
                    {m.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Live Audit Log */}
      <section aria-label="Audit log" className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-x-auto">
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
          <h2 className="font-title text-title-md text-light-on-surface font-semibold">
            Enterprise audit log
          </h2>
          <span className="text-xs text-light-on-surface-variant">Live from SQLite</span>
        </header>
        <table className="w-full text-left border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
              <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Actor</th>
              <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Event</th>
              <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Target</th>
              <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Change</th>
              <th className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface-variant">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-light-surface-container-low/40">
                <td className="px-gutter-lg py-gutter-sm text-xs font-medium text-light-on-surface">{log.actor}</td>
                <td className="px-gutter-lg py-gutter-sm text-xs text-light-on-surface-variant font-mono">{log.action}</td>
                <td className="px-gutter-lg py-gutter-sm text-xs font-mono text-light-primary">{log.target || 'Workspace'}</td>
                <td className="px-gutter-lg py-gutter-sm text-xs text-light-on-surface-variant">
                  {log.old_value ? `${log.old_value} → ${log.new_value}` : log.new_value}
                </td>
                <td className="px-gutter-lg py-gutter-sm text-xs text-light-on-surface-variant tabular-nums">
                  {log.timestamp ? new Date(log.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Recent'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Invite Modal */}
      {isInviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-sm p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-light-on-surface font-semibold">Invite squad member</h2>
              <button
                onClick={() => setIsInviteOpen(false)}
                className="w-7 h-7 flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleInviteSubmit} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-medium text-light-on-surface-variant mb-1">Work email</label>
                <input
                  type="email"
                  required
                  placeholder="name@acme.dev"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-light-on-surface-variant mb-1">Assign role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                >
                  <option value="Org Admin">Org Admin</option>
                  <option value="Project Admin">Project Admin</option>
                  <option value="Member">Member</option>
                  <option value="Viewer">Viewer</option>
                </select>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsInviteOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-sm text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 cursor-pointer"
                >
                  Send invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
