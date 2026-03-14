-- BoardWise Phase 8: Opponent Analyzer
-- Stores statistical and engine-based opponent profiles

CREATE TABLE IF NOT EXISTS "opponent_profiles" (
  "id"                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "platform"                 VARCHAR(50)  NOT NULL DEFAULT 'chesscom',
  "username"                 VARCHAR(100) NOT NULL,
  "stat_summary"             JSONB,
  "games_analyzed"           INTEGER      NOT NULL DEFAULT 0,
  "last_stat_at"             TIMESTAMP WITH TIME ZONE,
  "stockfish_patterns"       JSONB,
  "stockfish_status"         VARCHAR(20)  NOT NULL DEFAULT 'none',
  "stockfish_error"          TEXT,
  "stockfish_games_analyzed" INTEGER      NOT NULL DEFAULT 0,
  "last_stockfish_at"        TIMESTAMP WITH TIME ZONE,
  "created_at"               TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updated_at"               TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS "opponent_profiles_platform_username_idx"
  ON "opponent_profiles" ("platform", "username");

CREATE INDEX IF NOT EXISTS "opponent_profiles_username_idx"
  ON "opponent_profiles" ("username");

CREATE INDEX IF NOT EXISTS "opponent_profiles_stockfish_status_idx"
  ON "opponent_profiles" ("stockfish_status");
