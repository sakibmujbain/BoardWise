'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { UserPlus, Trash2, ChevronLeft, ChevronRight, Trophy, Zap, Target, TrendingDown, Brain, RefreshCw } from 'lucide-react';
import { ScoutingModal } from '@/components/groups/scouting-modal';
import { AwardsGrid } from '@/components/groups/awards-grid';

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
interface TiltEntry {
  memberId: string;
  username: string;
  gamesPlayed: number;
  ironMindGames: number;
  ironMindWins: number;
  ironMindRating: number | null;
  biggestTiltDrop: number;
}
interface TiltLeaderboardData {
  ironMindLeaderboard: TiltEntry[];
  tilterLeaderboard: TiltEntry[];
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
    <form onSubmit={submit} className="flex gap-1.5 sm:gap-2 flex-wrap sm:flex-nowrap">
      <input
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="Chess.com username"
        className="flex-1 min-w-0 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs sm:text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />
      <button type="submit" disabled={loading || !username.trim()}
        className="flex items-center gap-1 px-3 py-1.5 sm:px-4 sm:py-2 bg-indigo-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 shrink-0">
        <UserPlus size={12} className="sm:w-3.5 sm:h-3.5" /> {loading ? '…' : 'Add'}
      </button>
      {error && <p className="text-red-500 text-xs self-center w-full sm:w-auto">{error}</p>}
    </form>
  );
}

// ─── Tables ───────────────────────────────────────────────────────────────────

function LeaderboardTable({ entries, highlights, onScout }: Pick<LeaderboardData, 'entries' | 'highlights'> & { onScout: (u: string) => void }) {
  const rankIcon = (rank: number) => {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `#${rank}`;
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <p className="flex items-center gap-1.5 text-[10px] sm:text-xs text-indigo-600/80 dark:text-indigo-400/80 font-medium">
        <Target size={12} className="shrink-0" />
        Click a player to open Target Practice
      </p>
      {/* Highlights — compact on mobile */}
      {highlights?.mostImproved || highlights?.mostActive ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
          {highlights.mostImproved && (
            <button
              type="button"
              onClick={() => onScout(highlights.mostImproved!.username)}
              className="flex items-center gap-2 sm:gap-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg sm:rounded-xl p-2 sm:p-3 text-left w-full hover:bg-green-100 dark:hover:bg-green-900/30 active:scale-[0.99] transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-green-500/50"
              title="Target Practice"
            >
              <Trophy size={16} className="text-green-600 shrink-0 sm:w-5 sm:h-5" />
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs text-green-600 dark:text-green-400 font-semibold uppercase tracking-wide">Most Improved</p>
                <p className="font-bold text-sm sm:text-base text-green-800 dark:text-green-300 truncate">{highlights.mostImproved.username}</p>
                <p className="text-[10px] sm:text-xs text-green-700 dark:text-green-400">+{highlights.mostImproved.ratingDelta} this week</p>
              </div>
            </button>
          )}
          {highlights.mostActive && (
            <button
              type="button"
              onClick={() => onScout(highlights.mostActive!.username)}
              className="flex items-center gap-2 sm:gap-3 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-lg sm:rounded-xl p-2 sm:p-3 text-left w-full hover:bg-indigo-100 dark:hover:bg-indigo-900/30 active:scale-[0.99] transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              title="Target Practice"
            >
              <Zap size={16} className="text-indigo-600 shrink-0 sm:w-5 sm:h-5" />
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs text-indigo-600 dark:text-indigo-400 font-semibold uppercase tracking-wide">Most Active</p>
                <p className="font-bold text-sm sm:text-base text-indigo-800 dark:text-indigo-300 truncate">{highlights.mostActive.username}</p>
                <p className="text-[10px] sm:text-xs text-indigo-700 dark:text-indigo-400">{highlights.mostActive.gamesPlayed} games</p>
              </div>
            </button>
          )}
        </div>
      ) : null}

      {/* Table — compact on mobile, horizontal scroll */}
      <div className="overflow-x-auto -mx-0.5 min-w-0">
        <table className="w-full text-xs sm:text-sm min-w-[320px]">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700 text-[10px] sm:text-xs text-gray-500 dark:text-gray-400 uppercase">
              <th className="pb-1.5 sm:pb-2 text-left font-medium w-6 sm:w-8">#</th>
              <th className="pb-1.5 sm:pb-2 text-left font-medium">Player</th>
              <th className="pb-1.5 sm:pb-2 text-center font-medium">G</th>
              <th className="pb-1.5 sm:pb-2 text-center font-medium">W/D/L</th>
              <th className="pb-1.5 sm:pb-2 text-center font-medium">%</th>
              <th className="pb-1.5 sm:pb-2 text-right font-medium">Δ</th>
              <th className="pb-1.5 sm:pb-2 text-right font-medium w-8"></th>
            </tr>
          </thead>
          <tbody>
            {(entries || []).map((e) => (
              <tr
                key={e.memberId}
                role="button"
                tabIndex={0}
                onClick={() => onScout(e.username)}
                onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onScout(e.username); } }}
                className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-inset"
              >
                <td className="py-2 sm:py-2.5 text-gray-500 text-xs sm:text-sm font-medium">{rankIcon(e.rank)}</td>
                <td className="py-2 sm:py-2.5">
                  <span className="font-semibold text-gray-900 dark:text-gray-100 truncate max-w-[80px] sm:max-w-none block">{e.username}</span>
                </td>
                <td className="py-2 sm:py-2.5 text-center font-bold">{e.gamesPlayed || '—'}</td>
                <td className="py-2 sm:py-2.5 text-center">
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
                <td className="py-2 sm:py-2.5 text-center">
                  {e.winRate !== null ? (
                    <span className={`font-bold ${e.winRate >= 60 ? 'text-green-600' : e.winRate >= 50 ? 'text-indigo-600' : e.winRate >= 40 ? 'text-yellow-600' : 'text-red-500'}`}>
                      {e.winRate}%
                    </span>
                  ) : <span className="text-gray-300">—</span>}
                </td>
                <td className="py-2 sm:py-2.5 text-right">{ratingBadge(e.ratingDelta)}</td>
                <td className="py-2 sm:py-2.5 text-right" onClick={(ev) => ev.stopPropagation()}>
                  <button
                    onClick={() => onScout(e.username)}
                    className="inline-flex items-center justify-center p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-900/30 rounded-md transition-colors"
                    title="Target Practice"
                  >
                    <Target size={14} className="sm:w-4 sm:h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(!entries || entries.length === 0) && (
          <p className="text-center text-gray-400 py-8 text-sm">No members yet.</p>
        )}
      </div>
    </div>
  );
}

function TiltLeaderboardTable({ data }: { data: TiltLeaderboardData }) {
  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h3 className="text-xs sm:text-sm font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 mb-2 sm:mb-3">
          <Brain size={14} className="sm:w-[18px] sm:h-[18px]" /> <span className="truncate">Iron Mind (win rate after loss)</span>
        </h3>
        <div className="overflow-x-auto -mx-0.5 min-w-0">
          <table className="w-full text-xs sm:text-sm min-w-[260px]">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 text-[10px] sm:text-xs text-gray-500 dark:text-gray-400 uppercase">
                <th className="pb-1.5 sm:pb-2 text-left font-medium w-6">#</th>
                <th className="pb-1.5 sm:pb-2 text-left font-medium">Player</th>
                <th className="pb-1.5 sm:pb-2 text-center font-medium">Games</th>
                <th className="pb-1.5 sm:pb-2 text-right font-medium">%</th>
              </tr>
            </thead>
            <tbody>
              {!data || !data.ironMindLeaderboard || data.ironMindLeaderboard.length === 0 ? (
                <tr><td colSpan={4} className="py-3 text-center text-gray-400 text-xs">Not enough data.</td></tr>
              ) : data.ironMindLeaderboard.map((e, i) => (
                <tr key={e.username} className="border-b border-gray-100 dark:border-gray-800">
                  <td className="py-2 sm:py-2.5 text-gray-500 font-medium">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}</td>
                  <td className="py-2 sm:py-2.5 font-semibold text-gray-900 dark:text-gray-100 truncate max-w-[100px] sm:max-w-none">{e.username}</td>
                  <td className="py-2 sm:py-2.5 text-center">{e.ironMindGames}</td>
                  <td className="py-2 sm:py-2.5 text-right font-bold text-indigo-600 dark:text-indigo-400">{e.ironMindRating}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <h3 className="text-xs sm:text-sm font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5 mb-2 sm:mb-3">
          <TrendingDown size={14} className="sm:w-[18px] sm:h-[18px]" /> <span className="truncate">Biggest Tilter</span>
        </h3>
        <div className="overflow-x-auto -mx-0.5 min-w-0">
          <table className="w-full text-xs sm:text-sm min-w-[200px]">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 text-[10px] sm:text-xs text-gray-500 dark:text-gray-400 uppercase">
                <th className="pb-1.5 sm:pb-2 text-left font-medium w-6">#</th>
                <th className="pb-1.5 sm:pb-2 text-left font-medium">Player</th>
                <th className="pb-1.5 sm:pb-2 text-right font-medium">Drop</th>
              </tr>
            </thead>
            <tbody>
              {!data || !data.tilterLeaderboard || data.tilterLeaderboard.length === 0 ? (
                <tr><td colSpan={3} className="py-3 text-center text-gray-400 text-xs">No significant tilt sessions.</td></tr>
              ) : data.tilterLeaderboard.map((e, i) => (
                <tr key={e.username} className="border-b border-gray-100 dark:border-gray-800">
                  <td className="py-2 sm:py-2.5 text-gray-500 font-medium">{i === 0 ? '📉' : `#${i + 1}`}</td>
                  <td className="py-2 sm:py-2.5 font-semibold text-gray-900 dark:text-gray-100 truncate max-w-[100px] sm:max-w-none">{e.username}</td>
                  <td className="py-2 sm:py-2.5 text-right font-bold text-red-500">-{e.biggestTiltDrop}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
  const [tiltLeaderboard, setTiltLeaderboard] = useState<TiltLeaderboardData | null>(null);
  
  const [loading, setLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const [tab, setTab] = useState<'rating' | 'tilt'>('rating');
  const [scoutUser, setScoutUser] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncTrigger, setSyncTrigger] = useState(0);

  const weekParam = getWeekStart(weekOffset);

  const loadLeaderboards = useCallback(async (wParam: string, forceSync = false) => {
    try {
      const qs = forceSync ? '&sync=true' : '';
      const [lbRes, tiltRes] = await Promise.all([
        fetch(`/api/groups/${groupId}/leaderboard?week=${wParam}${qs}`),
        fetch(`/api/groups/${groupId}/tilt-leaderboard?week=${wParam}${qs}`)
      ]);
      
      if (lbRes.ok) setLeaderboard(await lbRes.json());
      if (tiltRes.ok) setTiltLeaderboard(await tiltRes.json());
    } catch (err) {
      console.error(err);
    }
  }, [groupId]);

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      setSyncTrigger(Date.now());
      await loadLeaderboards(weekParam, true);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    fetch(`/api/groups/${groupId}`)
      .then((r) => r.json())
      .then((d: { group?: Group; members?: Member[] }) => {
        if (d.group) setGroup(d.group);
        setMembers(d.members ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
    loadLeaderboards(weekParam);
  }, [groupId, weekParam, loadLeaderboards]);

  const removeMember = async (memberId: string) => {
    if (!confirm('Remove this member?')) return;
    setRemovingId(memberId);
    await fetch(`/api/groups/${groupId}/members/${memberId}`, { method: 'DELETE' });
    setMembers((prev) => prev.filter((m) => m.id !== memberId));
    setRemovingId(null);
    loadLeaderboards(weekParam);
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
    <div className="max-w-4xl mx-auto px-3 py-4 sm:px-4 sm:py-6 space-y-4 sm:space-y-6 min-w-0">
      <Link href="/dashboard/groups" className="text-xs sm:text-sm text-indigo-600 hover:underline flex items-center gap-1">
        ← Groups
      </Link>

      {/* Group header — compact on mobile */}
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-3 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100 truncate">{group.name}</h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              {members.length} member{members.length !== 1 ? 's' : ''}
            </p>
          </div>
          <button
            onClick={handleSync}
            disabled={isSyncing}
            className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 sm:px-3 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300 rounded-lg transition-colors disabled:opacity-50 shrink-0"
          >
            <RefreshCw size={12} className={isSyncing ? "animate-spin" : ""} />
            {isSyncing ? '…' : 'Sync'}
          </button>
        </div>

        {/* Add member — single row on mobile */}
        <div className="mt-3 sm:mt-4">
          <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 mb-1.5 sm:mb-2">
            Add member
          </p>
          <AddMemberForm
            groupId={groupId}
            onAdded={(m) => {
              setMembers((prev) => [...prev, m]);
              loadLeaderboards(weekParam);
            }}
          />
        </div>

        {/* Member chips — smaller, scroll on mobile if many */}
        {members.length > 0 && (
          <div className="mt-3 sm:mt-4 overflow-x-auto -mx-0.5">
            <div className="flex flex-wrap gap-1.5 sm:gap-2 min-w-0">
              {members.map((m) => (
                <div key={m.id}
                  className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-full px-2 py-0.5 sm:px-3 sm:py-1 text-xs sm:text-sm shrink-0">
                  <span className="text-gray-700 dark:text-gray-300 max-w-[100px] sm:max-w-none truncate">{m.username}</span>
                  <button
                    onClick={() => removeMember(m.id)}
                    disabled={removingId === m.id}
                    className="text-gray-400 hover:text-red-500 transition-colors disabled:opacity-30 p-0.5"
                    title="Remove"
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <AwardsGrid groupId={groupId} weekParam={weekParam} syncTrigger={syncTrigger} />

      {/* Leaderboards */}
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-3 sm:p-5">
        {/* Tabs + week selector — stack on mobile, compact buttons */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-3 sm:mb-5">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 -mx-0.5">
            <button
              onClick={() => setTab('rating')}
              className={`px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors shrink-0 ${
                tab === 'rating' 
                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400' 
                  : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800'
              }`}
            >
              Rating
            </button>
            <button
              onClick={() => setTab('tilt')}
              className={`px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors flex items-center gap-1 shrink-0 ${
                tab === 'tilt' 
                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400' 
                  : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800'
              }`}
            >
              <Brain size={12} /> Psychology
            </button>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <button onClick={() => setWeekOffset((o) => o - 1)}
              className="p-1 sm:p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800">
              <ChevronLeft size={14} />
            </button>
            <span className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 min-w-[120px] sm:min-w-[160px] text-center">
              {leaderboard ? formatWeek(leaderboard.weekStart) : '…'}
            </span>
            <button onClick={() => setWeekOffset((o) => Math.min(0, o + 1))}
              disabled={weekOffset >= 0}
              className="p-1 sm:p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-30">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {tab === 'rating' ? (
          leaderboard && leaderboard.entries ? (
            <LeaderboardTable entries={leaderboard.entries} highlights={leaderboard.highlights} onScout={setScoutUser} />
          ) : (
            <div className="flex items-center justify-center h-32">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600" />
            </div>
          )
        ) : (
          tiltLeaderboard && tiltLeaderboard.ironMindLeaderboard ? (
            <TiltLeaderboardTable data={tiltLeaderboard} />
          ) : (
            <div className="flex items-center justify-center h-32">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600" />
            </div>
          )
        )}
      </div>

      {scoutUser && (
        <ScoutingModal 
          groupId={groupId} 
          username={scoutUser} 
          onClose={() => setScoutUser(null)} 
        />
      )}
    </div>
  );
}
