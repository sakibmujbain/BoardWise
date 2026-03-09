'use client';

import { useEffect, useState } from 'react';
import { Target, X, ExternalLink, ShieldAlert, Crosshair, Swords } from 'lucide-react';
import Link from 'next/link';

interface ScoutData {
  insights: Array<{ type: string; text: string; opening?: string }>;
  strengths: Array<{ name: string; winRate: number; total: number }>;
  weaknesses: Array<{ name: string; winRate: number; total: number }>;
  totalAnalyzed: number;
}

interface ScoutingModalProps {
  groupId: string;
  username: string;
  onClose: () => void;
}

export function ScoutingModal({ groupId, username, onClose }: ScoutingModalProps) {
  const [data, setData] = useState<ScoutData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/groups/${groupId}/scout?username=${username}`)
      .then((res) => res.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setData(d);
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  }, [groupId, username]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-gray-900 w-full max-w-lg rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
            <Target size={20} />
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
              Target Practice: <span className="text-indigo-600 dark:text-indigo-400">{username}</span>
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
              <p className="text-sm text-gray-500">Analyzing recent games...</p>
            </div>
          ) : error ? (
            <div className="text-center py-8">
              <p className="text-red-500">{error}</p>
            </div>
          ) : data ? (
            <div className="space-y-6">
              <p className="text-xs text-gray-500 text-center uppercase tracking-wider font-semibold">
                Based on last {data.totalAnalyzed} games
              </p>

              {/* Insights */}
              {data.insights.length > 0 && (
                <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/50 rounded-xl p-4">
                  <h3 className="text-sm font-bold text-indigo-800 dark:text-indigo-300 mb-3 flex items-center gap-2">
                    <Crosshair size={16} /> Key Insights
                  </h3>
                  <ul className="space-y-2">
                    {data.insights.map((insight, idx) => (
                      <li key={idx} className="text-sm text-indigo-900 dark:text-indigo-200 flex items-start gap-2">
                        <span className="text-indigo-500 mt-0.5">•</span>
                        <span>{insight.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Weaknesses */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-red-600 dark:text-red-400 flex items-center gap-2">
                    <ShieldAlert size={16} /> Exploitable Weaknesses
                  </h3>
                  {data.weaknesses.length > 0 ? (
                    data.weaknesses.map((w) => (
                      <div key={w.name} className="bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 p-3 rounded-lg">
                        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{w.name}</p>
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                          {w.winRate}% win rate ({w.total} games)
                        </p>
                        <Link
                          href={`/dashboard/learn?opening=${encodeURIComponent(w.name)}`}
                          className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 bg-red-100 dark:bg-red-900/30 px-2 py-1.5 rounded hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors"
                        >
                          <ExternalLink size={12} /> Practice this line
                        </Link>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-gray-500 italic">No clear weaknesses found.</p>
                  )}
                </div>

                {/* Strengths */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-green-600 dark:text-green-400 flex items-center gap-2">
                    <Swords size={16} /> Avoid Playing Into
                  </h3>
                  {data.strengths.length > 0 ? (
                    data.strengths.map((s) => (
                      <div key={s.name} className="bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/30 p-3 rounded-lg">
                        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{s.name}</p>
                        <p className="text-xs text-green-600 dark:text-green-400 mt-1">
                          {s.winRate}% win rate ({s.total} games)
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-gray-500 italic">No dominant openings found.</p>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
