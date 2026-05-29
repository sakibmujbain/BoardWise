import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@chess/db';
import { sql } from 'drizzle-orm';
import { getCached } from '@/lib/cache';

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = req.nextUrl;
  const color = searchParams.get('color'); // 'white' | 'black' | null
  const timeClass = searchParams.get('timeClass');
  const minGames = parseInt(searchParams.get('minGames') ?? '2', 10);

  const userId = session.user.id;

  const cacheKey = `openings:${userId}:${color ?? 'all'}:${timeClass ?? 'all'}:${minGames}`;
  const result = await getCached(cacheKey, 3600, async () => {
  // Exponential decay weight: half-life = 90 days.
  // A game played today has weight 1.0; one played 90 days ago ≈ 0.37; 180 days ago ≈ 0.13.
  const HALF_LIFE_SECONDS = 90 * 86400;
  // Opening stats aggregation
  const rows = await db.execute(sql`
    SELECT
      COALESCE(g.eco, 'Unknown') AS eco,
      COALESCE(NULLIF(g.opening_name, ''), g.eco, 'Unknown Opening') AS opening_name,
      g.color,
      COUNT(*)::int                                          AS games,
      SUM(CASE WHEN g.result = 'win'  THEN 1 ELSE 0 END)::int AS wins,
      SUM(CASE WHEN g.result = 'draw' THEN 1 ELSE 0 END)::int AS draws,
      SUM(CASE WHEN g.result = 'loss' THEN 1 ELSE 0 END)::int AS losses,
      ROUND(
        100.0 * SUM(CASE WHEN g.result = 'win' THEN 1 ELSE 0 END) / COUNT(*),
        1
      )                                                      AS win_rate,
      ROUND(AVG(g.opponent_rating))::int                     AS avg_opponent_rating,
      ROUND(AVG(g.player_rating))::int                       AS avg_player_rating,
      MIN(g.end_time)                                        AS first_played,
      MAX(g.end_time)                                        AS last_played,
      -- Recency score: sum of decay weights (higher = played more recently)
      ROUND(
        CAST(SUM(EXP(-EXTRACT(EPOCH FROM (NOW() - g.end_time)) / ${HALF_LIFE_SECONDS})) AS numeric),
        2
      )                                                      AS recency_score,
      -- Win rate weighted by recency (recent wins count more)
      ROUND(
        CAST(
          100.0 * SUM(
            CASE WHEN g.result = 'win'
              THEN EXP(-EXTRACT(EPOCH FROM (NOW() - g.end_time)) / ${HALF_LIFE_SECONDS})
              ELSE 0
            END
          ) / NULLIF(SUM(EXP(-EXTRACT(EPOCH FROM (NOW() - g.end_time)) / ${HALF_LIFE_SECONDS})), 0)
        AS numeric),
        1
      )                                                      AS weighted_win_rate
    FROM games g
    WHERE g.user_id      = ${userId}
      AND g.eco          IS NOT NULL
      AND (${color}::text    IS NULL OR g.color::text      = ${color})
      AND (${timeClass}::text IS NULL OR g.time_class::text = ${timeClass})
    GROUP BY g.eco, g.opening_name, g.color
    HAVING COUNT(*) >= ${minGames}
    ORDER BY games DESC
    LIMIT 50
  `);

  // Leak data — first significant eval drop per opening (from analysis)
  const leakRows = await db.execute(sql`
    SELECT
      COALESCE(NULLIF(g.opening_name, ''), g.eco, 'Unknown Opening') AS opening_name,
      g.eco,
      g.color,
      AVG(atp.swing_cp)::int                           AS avg_swing_cp,
      AVG(atp.ply)::int                                AS avg_blunder_ply,
      COUNT(DISTINCT g.id)::int                        AS analyzed_games,
      MODE() WITHIN GROUP (ORDER BY atp.played_move_uci) AS most_common_blunder_move
    FROM games g
    JOIN analysis_turning_points atp ON atp.game_id = g.id
    WHERE g.user_id = ${userId}
      AND atp.swing_cp >= 100
      AND atp.ply <= 30
      AND (${color}::text IS NULL OR g.color::text = ${color})
    GROUP BY g.opening_name, g.eco, g.color
    HAVING COUNT(DISTINCT g.id) >= 1
    ORDER BY avg_swing_cp DESC
    LIMIT 20
  `);

  return { openings: rows as unknown[], leaks: leakRows as unknown[] };
  });

  return NextResponse.json(result);
}
