'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, Plus, Trash2, ArrowRight } from 'lucide-react';

interface Group {
  id: string;
  name: string;
  created_at: string;
  member_count: number;
}

function CreateGroupModal({ onClose, onCreated }: { onClose: () => void; onCreated: (g: Group) => void }) {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    const r = await fetch('/api/groups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await r.json() as { group?: Group; error?: string };
    setLoading(false);
    if (!r.ok) { setError(data.error ?? 'Failed to create group.'); return; }
    if (data.group) onCreated(data.group);
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl p-6 w-full max-w-sm">
        <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">Create Group</h2>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Group name
            </label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Chess Club 2026"
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
            {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800">
              Cancel
            </button>
            <button type="submit" disabled={loading || !name.trim()}
              className="px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 font-medium">
              {loading ? 'Creating…' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function GroupsPage() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/groups')
      .then((r) => r.json())
      .then((d: { groups?: Group[] }) => { setGroups(d.groups ?? []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const deleteGroup = async (id: string) => {
    if (!confirm('Delete this group? This cannot be undone.')) return;
    setDeleting(id);
    await fetch(`/api/groups/${id}`, { method: 'DELETE' });
    setGroups((prev) => prev.filter((g) => g.id !== id));
    setDeleting(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-3 py-4 sm:px-4 sm:py-6 space-y-4 sm:space-y-6 min-w-0">
      {showCreate && (
        <CreateGroupModal
          onClose={() => setShowCreate(false)}
          onCreated={(g) => { setGroups((prev) => [g as unknown as Group, ...prev]); setShowCreate(false); }}
        />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">Groups</h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Track weekly progress with friends
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center justify-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 bg-indigo-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-indigo-700 transition-colors shrink-0"
        >
          <Plus size={14} /> New Group
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="text-center py-12 sm:py-16 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 px-4">
          <Users size={40} className="mx-auto text-gray-300 dark:text-gray-600 mb-3 sm:mb-4 sm:w-12 sm:h-12" />
          <h2 className="text-base sm:text-lg font-semibold text-gray-700 dark:text-gray-300">No groups yet</h2>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1.5 mb-4 sm:mb-6 max-w-xs mx-auto">
            Create a group and add Chess.com usernames to start a weekly leaderboard.
          </p>
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 sm:px-5 bg-indigo-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-indigo-700"
          >
            Create your first group
          </button>
        </div>
      ) : (
        <div className="space-y-2 sm:space-y-3">
          {groups.map((g) => (
            <div
              key={g.id}
              className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-3 sm:p-4 flex items-center gap-3 sm:gap-4 min-w-0"
            >
              <div className="flex-shrink-0 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
                <Users size={16} className="text-indigo-600 dark:text-indigo-400 sm:w-[18px] sm:h-[18px]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 dark:text-gray-100 truncate text-sm sm:text-base">{g.name}</p>
                <p className="text-[10px] sm:text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {g.member_count} member{g.member_count !== 1 ? 's' : ''}
                  <span className="hidden sm:inline"> · Created {new Date(g.created_at).toLocaleDateString()}</span>
                </p>
              </div>
              <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
                <button
                  onClick={() => deleteGroup(g.id)}
                  disabled={deleting === g.id}
                  className="p-1.5 sm:p-2 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-30"
                  title="Delete group"
                >
                  <Trash2 size={14} />
                </button>
                <Link
                  href={`/dashboard/groups/${g.id}`}
                  className="flex items-center gap-1 px-2.5 py-1.5 sm:px-3 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs sm:text-sm font-medium hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
                >
                  View <ArrowRight size={12} className="sm:w-3.5 sm:h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
