'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { UserPlus, Trash2, ChevronLeft, ChevronRight, Trophy, Zap } from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Member { id: string; username: string; platform: string; added_at: string; }
interface Group { id: string; name: string; created_at: string; }
interface LeaderboardEntry {
  rank: number; memberId: string; username: string;
  gamesPlayed: number; wins: number; losses: number; draws: number;
  ratingDelta: number; winRate: number | null; isRegistered: boolean;
}
interface LeaderboardData {
  weekStart: string; weekEnd: string;
  entries: LeaderboardEntry[];
  highlights: {
    mostImproved: LeaderboardEntry | null;
    mostActive: LeaderboardEntry | null;
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getWeekStart(offset = 0): string {
  const d = new Date();
  const day = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + (day === 0 ? -6 : 1 - day) + offset * 7);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

function formatWeek(isoStart: string): string {
  const start = new Date(isoStart);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return `${start.toLocaleDateString('en', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

function ratingBadge(delta: number) {
  if (delta > 0) return <span className="text-green-600 font-mono text-sm font-bold">+{delta}</span>;
  if (delta < 0) return <span className="text-red-500 font-mono text-sm font-bold">{delta}</span>;
  return <span className="text-gray-400 font-mono text-sm">—</span>;
}

// ─── Add member form ──────────────────────────────────────────────────────────

function AddMemberForm({ groupId, onAdded }: { groupId: string; onAdded: (m: Member) => void }) {
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    const r = await fetch(`/api/groups/${groupId}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, platform: 'chesscom' }),
    });
    const data = await r.json() as { member?: Member; error?: string };
    setLoading(false);
    if (!r.ok) { setError(data.error ?? 'Failed.'); return; }
    if (data.member) { onAdded(data.member); setUsername(''); }
  };

  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="Chess.com username"
        className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />
      <button type="submit" disabled={loading || !username.trim()}
        className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50">
        <UserPlus size={14} /> {loading ? '…' : 'Add'}
      </button>
      {error && <p className="text-red-500 text-xs self-center">{error}</p>}
    </form>
  );
}

// ─── Leaderboard table ────────────────────────────────────────────────────────

function LeaderboardTable({ entries, highlights }: Pick<LeaderboardData, 'entries' | 'highlights'>) {
  const rankIcon = (rank: number) => {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `#${rank}`;
  };

  return (
    <div className="space-y-4">
      {/* Highlights */}
      {(highlights.mostImproved || highlights.mostActive) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {highlights.mostImproved && (
            <div className="flex items-center gap-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-3">
              <Trophy size={20} className="text-green-600 shrink-0" />
              <div>
                <p className="text-xs text-green-600 dark:text-green-400 font-semibold uppercase tracking-wide">Most Improved</p>
                <p className="font-bold text-green-800 dark:text-green-300">{highlights.mostImproved.username}</p>
                <p className="text-xs text-green-700 dark:text-green-400">+{highlights.mostImproved.ratingDelta} rating this week</p>
              </div>
            </div>
          )}
          {highlights.mostActive && (
            <div className="flex items-center gap-3 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3">
              <Zap size={20} className="text-indigo-600 shrink-0" />
              <div>
                <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold uppercase tracking-wide">Most Active</p>
                <p className="font-bold text-indigo-800 dark:text-indigo-300">{highlights.mostActive.username}</p>
                <p className="text-xs text-indigo-700 dark:text-indigo-400">{highlights.mostActive.gamesPlayed} games played</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 uppercase">
              <th className="pb-2 text-left font-medium w-8">#</th>
              <th className="pb-2 text-left font-medium">Player</th>
              <th className="pb-2 text-center font-medium">Games</th>
              <th className="pb-2 text-center font-medium">W/D/L</th>
              <th className="pb-2 text-center font-medium">Win%</th>
              <th className="pb-2 text-right font-medium">Rating Δ</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.memberId} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                <td className="py-2.5 text-gray-500 text-sm font-medium">{rankIcon(e.rank)}</td>
                <td className="py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-900 dark:text-gray-100">{e.username}</span>
                    {!e.isRegistered && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500">
                        not linked
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 text-center font-bold">{e.gamesPlayed || '—'}</td>
                <td className="py-2.5 text-center">
                  {e.gamesPlayed > 0 ? (
                    <span>
                      <span className="text-green-600">{e.wins}</span>
                      <span className="text-gray-400 mx-0.5">/</span>
                      <span className="text-yellow-600">{e.draws}</span>
                      <span className="text-gray-400 mx-0.5">/</span>
                      <span className="text-red-500">{e.losses}</span>
                    </span>
                  ) : <span className="text-gray-300">—</span>}
                </td>
                <td className="py-2.5 text-center">
                  {e.winRate !== null ? (
                    <span className={`font-bold ${e.winRate >= 60 ? 'text-green-600' : e.winRate >= 50 ? 'text-indigo-600' : e.winRate >= 40 ? 'text-yellow-600' : 'text-red-500'}`}>
                      {e.winRate}%
                    </span>
                  ) : <span className="text-gray-300">—</span>}
                </td>
                <td className="py-2.5 text-right">{ratingBadge(e.ratingDelta)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {entries.length === 0 && (
          <p className="text-center text-gray-400 py-8 text-sm">No members yet.</p>
        )}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function GroupDetailPage() {
  const params = useParams();
  const groupId = params.id as string;

  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const weekParam = getWeekStart(weekOffset);

  const loadLeaderboard = useCallback(async (wParam: string) => {
    const r = await fetch(`/api/groups/${groupId}/leaderboard?week=${wParam}`);
    if (r.ok) setLeaderboard(await r.json() as LeaderboardData);
  }, [groupId]);

  useEffect(() => {
    fetch(`/api/groups/${groupId}`)
      .then((r) => r.json())
      .then((d: { group?: Group; members?: Member[] }) => {
        if (d.group) setGroup(d.group);
        setMembers(d.members ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
    loadLeaderboard(weekParam);
  }, [groupId, weekParam, loadLeaderboard]);

  const removeMember = async (memberId: string) => {
    if (!confirm('Remove this member?')) return;
    setRemovingId(memberId);
    await fetch(`/api/groups/${groupId}/members/${memberId}`, { method: 'DELETE' });
    setMembers((prev) => prev.filter((m) => m.id !== memberId));
    setRemovingId(null);
    loadLeaderboard(weekParam);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="p-8 text-center">
        <p className="text-red-500">Group not found.</p>
        <Link href="/dashboard/groups" className="text-indigo-600 hover:underline text-sm mt-2 block">← Groups</Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <Link href="/dashboard/groups" className="text-sm text-indigo-600 hover:underline flex items-center gap-1">
        ← Groups
      </Link>

      {/* Group header */}
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{group.name}</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          {members.length} member{members.length !== 1 ? 's' : ''}
        </p>

        {/* Add member */}
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 mb-2">
            Add member
          </p>
          <AddMemberForm
            groupId={groupId}
            onAdded={(m) => {
              setMembers((prev) => [...prev, m]);
              loadLeaderboard(weekParam);
            }}
          />
        </div>

        {/* Member chips */}
        {members.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {members.map((m) => (
              <div key={m.id}
                className="flex items-center gap-1.5 bg-gray-100 dark:bg-gray-800 rounded-full px-3 py-1 text-sm">
                <span className="text-gray-700 dark:text-gray-300">{m.username}</span>
                <button
                  onClick={() => removeMember(m.id)}
                  disabled={removingId === m.id}
                  className="text-gray-400 hover:text-red-500 transition-colors disabled:opacity-30"
                  title="Remove"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Leaderboard */}
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
        {/* Week selector */}
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200">Weekly Leaderboard</h2>
          <div className="flex items-center gap-2">
            <button onClick={() => setWeekOffset((o) => o - 1)}
              className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800">
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm text-gray-600 dark:text-gray-400 min-w-[160px] text-center">
              {leaderboard ? formatWeek(leaderboard.weekStart) : '…'}
            </span>
            <button onClick={() => setWeekOffset((o) => Math.min(0, o + 1))}
              disabled={weekOffset >= 0}
              className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-30">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {leaderboard ? (
          <LeaderboardTable entries={leaderboard.entries} highlights={leaderboard.highlights} />
        ) : (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600" />
          </div>
        )}

        <p className="text-xs text-gray-400 dark:text-gray-500 mt-4">
          * Only members who have a BoardWise account linked to their Chess.com username appear in rankings.
          Add them at <Link href="/settings" className="text-indigo-500 hover:underline">Settings</Link>.
        </p>
      </div>
    </div>
  );
}
