'use client';

import { useEffect, useState } from 'react';
import { Target, Zap, Shield, Handshake } from 'lucide-react';

interface AwardData {
  username: string;
  description: string;
}

interface AwardsResponse {
  awards: {
    giantSlayer?: AwardData;
    sniper?: AwardData;
    grinder?: AwardData;
    pacifist?: AwardData;
  };
}

export function AwardsGrid({ groupId, weekParam, syncTrigger = 0 }: { groupId: string; weekParam: string; syncTrigger?: number }) {
  const [data, setData] = useState<AwardsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = syncTrigger > 0 ? '&sync=true' : '';
    fetch(`/api/groups/${groupId}/awards?week=${weekParam}${qs}`)
      .then((res) => res.json())
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [groupId, weekParam, syncTrigger]);

  if (loading) {
    return (
      <div className="flex justify-center py-6">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600" />
      </div>
    );
  }

  if (!data || !data.awards || Object.keys(data.awards).length === 0) {
    return null; // Not enough games to generate awards
  }

  const { giantSlayer, sniper, grinder, pacifist } = data.awards;

  type MobileCardConfig = {
    key: string;
    username: string;
    description: string;
    icon: typeof Shield;
    label: string;
    gradient: string;
    border: string;
    iconColor: string;
    labelColor: string;
    descColor: string;
  };
  const mobileCards: MobileCardConfig[] = [
    giantSlayer && {
      key: 'giantSlayer',
      ...giantSlayer,
      icon: Shield,
      label: 'Giant Slayer',
      gradient: 'bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/10',
      border: 'border-amber-200 dark:border-amber-800/50',
      iconColor: 'text-amber-500',
      labelColor: 'text-amber-700 dark:text-amber-500',
      descColor: 'text-amber-900/70 dark:text-amber-200/70',
    },
    sniper && {
      key: 'sniper',
      ...sniper,
      icon: Target,
      label: 'The Sniper',
      gradient: 'bg-gradient-to-br from-red-50 to-rose-50 dark:from-red-900/20 dark:to-rose-900/10',
      border: 'border-red-200 dark:border-red-800/50',
      iconColor: 'text-red-500',
      labelColor: 'text-red-700 dark:text-red-500',
      descColor: 'text-red-900/70 dark:text-red-200/70',
    },
    grinder && {
      key: 'grinder',
      ...grinder,
      icon: Zap,
      label: 'The Grinder',
      gradient: 'bg-gradient-to-br from-blue-50 to-cyan-50 dark:from-blue-900/20 dark:to-cyan-900/10',
      border: 'border-blue-200 dark:border-blue-800/50',
      iconColor: 'text-blue-500',
      labelColor: 'text-blue-700 dark:text-blue-500',
      descColor: 'text-blue-900/70 dark:text-blue-200/70',
    },
    pacifist && {
      key: 'pacifist',
      ...pacifist,
      icon: Handshake,
      label: 'The Pacifist',
      gradient: 'bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-900/20 dark:to-teal-900/10',
      border: 'border-emerald-200 dark:border-emerald-800/50',
      iconColor: 'text-emerald-500',
      labelColor: 'text-emerald-700 dark:text-emerald-500',
      descColor: 'text-emerald-900/70 dark:text-emerald-200/70',
    },
  ].filter(Boolean) as MobileCardConfig[];

  return (
    <div className="mb-4 sm:mb-6">
      <div className="flex items-center gap-2 mb-2 sm:mb-3">
        <h2 className="text-sm sm:text-base font-semibold text-gray-800 dark:text-gray-200 uppercase tracking-wider">
          Wall of Fame
        </h2>
        <div className="h-px bg-gray-200 dark:bg-gray-800 flex-1" />
      </div>
      {/* Mobile: same design as desktop — gradients, decorative icon, accent colors — in horizontal scroll */}
      <div className="flex sm:hidden gap-3 overflow-x-auto pb-1 -mx-0.5 snap-x snap-mandatory">
        {mobileCards.map((c) => (
          <div
            key={c.key}
            className={`flex-shrink-0 w-[72%] max-w-[220px] snap-center rounded-xl p-3 relative overflow-hidden border ${c.gradient} ${c.border} group`}
          >
            <div className="absolute -right-3 -top-3 opacity-10 group-active:scale-110 transition-transform">
              <c.icon size={40} className={c.iconColor} />
            </div>
            <div className="flex items-center gap-1.5 mb-1 relative">
              <c.icon size={14} className={`shrink-0 ${c.labelColor}`} />
              <span className={`text-[10px] font-bold uppercase tracking-wider ${c.labelColor}`}>{c.label}</span>
            </div>
            <p className="font-bold text-gray-900 dark:text-gray-100 text-sm truncate relative">{c.username}</p>
            <p className={`text-[10px] leading-snug line-clamp-2 mt-0.5 relative ${c.descColor}`}>{c.description}</p>
          </div>
        ))}
      </div>
      {/* Desktop: grid */}
      <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {giantSlayer && (
          <div className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/10 border border-amber-200 dark:border-amber-800/50 p-4 rounded-xl relative overflow-hidden group">
            <div className="absolute -right-4 -top-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
              <Shield size={64} className="text-amber-500" />
            </div>
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-500 mb-1">
              <Shield size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">Giant Slayer</span>
            </div>
            <p className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-1">{giantSlayer.username}</p>
            <p className="text-xs text-amber-900/70 dark:text-amber-200/70 leading-snug">{giantSlayer.description}</p>
          </div>
        )}
        {sniper && (
          <div className="bg-gradient-to-br from-red-50 to-rose-50 dark:from-red-900/20 dark:to-rose-900/10 border border-red-200 dark:border-red-800/50 p-4 rounded-xl relative overflow-hidden group">
            <div className="absolute -right-4 -top-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
              <Target size={64} className="text-red-500" />
            </div>
            <div className="flex items-center gap-2 text-red-700 dark:text-red-500 mb-1">
              <Target size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">The Sniper</span>
            </div>
            <p className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-1">{sniper.username}</p>
            <p className="text-xs text-red-900/70 dark:text-red-200/70 leading-snug">{sniper.description}</p>
          </div>
        )}
        {grinder && (
          <div className="bg-gradient-to-br from-blue-50 to-cyan-50 dark:from-blue-900/20 dark:to-cyan-900/10 border border-blue-200 dark:border-blue-800/50 p-4 rounded-xl relative overflow-hidden group">
            <div className="absolute -right-4 -top-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
              <Zap size={64} className="text-blue-500" />
            </div>
            <div className="flex items-center gap-2 text-blue-700 dark:text-blue-500 mb-1">
              <Zap size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">The Grinder</span>
            </div>
            <p className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-1">{grinder.username}</p>
            <p className="text-xs text-blue-900/70 dark:text-blue-200/70 leading-snug">{grinder.description}</p>
          </div>
        )}
        {pacifist && (
          <div className="bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-900/20 dark:to-teal-900/10 border border-emerald-200 dark:border-emerald-800/50 p-4 rounded-xl relative overflow-hidden group">
            <div className="absolute -right-4 -top-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
              <Handshake size={64} className="text-emerald-500" />
            </div>
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-500 mb-1">
              <Handshake size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">The Pacifist</span>
            </div>
            <p className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-1">{pacifist.username}</p>
            <p className="text-xs text-emerald-900/70 dark:text-emerald-200/70 leading-snug">{pacifist.description}</p>
          </div>
        )}
      </div>
    </div>
  );
}
