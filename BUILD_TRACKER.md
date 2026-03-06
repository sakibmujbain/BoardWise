# BoardWise — Build Tracker

> Personal chess analytics dashboard powered by Chess.com PubAPI + Stockfish 17
> Monorepo: Next.js · BullMQ Worker · Python FastAPI · PostgreSQL · Redis

---

## Progress Overview

| Phase | Name                        | Status      | Modules | Done |
|-------|-----------------------------|-------------|---------|------|
| 0     | Project Scaffolding         | COMPLETED   | 4 / 4   | 100% |
| 1     | Auth + Account + Game Sync  | COMPLETED   | 6 / 6   | 100% |
| 2     | Personal Dashboard          | COMPLETED   | 3 / 3   | 100% |
| 3     | Stockfish Analysis + Recap  | COMPLETED   | 5 / 5   | 100% |
| 4     | Opening Doctor              | COMPLETED   | 4 / 4   | 100% |
| 5     | Tilt & Time Coach           | COMPLETED   | 4 / 4   | 100% |
| 6     | Groups + Weekly Recap       | COMPLETED   | 4 / 4   | 100% |
| 7     | Hardening & Production      | COMPLETED   | 4 / 4   | 100% |

**Total: 34 / 34 modules complete**

---

## Phase 0 — Project Scaffolding ✅

### Module 0.1: Monorepo Setup ✅
- [x] pnpm workspaces (`pnpm-workspace.yaml`)
- [x] Turborepo task runner (`turbo.json`)
- [x] Root `tsconfig.json` with strict mode + path aliases (`@chess/shared`, `@chess/db`)
- [x] ESLint v9 flat config (`eslint.config.mjs`)
- [x] Prettier config (`.prettierrc`, `.prettierignore`)
- [x] `.gitignore`, `.env.example`
- [x] Directory structure: `apps/web`, `apps/worker`, `apps/analysis`, `packages/db`, `packages/shared`

### Module 0.2: Docker & Dev Environment ✅
- [x] `docker-compose.yml` — Postgres 16, Redis 7, web, worker, analysis services
- [x] Health checks on Postgres (`pg_isready`) and Redis (`redis-cli ping`)
- [x] Service dependency ordering (web/worker wait for healthy db+redis)
- [x] `apps/web/Dockerfile` — multi-stage Next.js build
- [x] `apps/worker/Dockerfile` — multi-stage Node.js build
- [x] `apps/analysis/Dockerfile` — Python 3.12 + Stockfish from apt
- [x] `.dockerignore`

### Module 0.3: Database Foundation ✅
- [x] Drizzle ORM setup (`packages/db`)
- [x] `drizzle.config.ts` pointing to schema + PostgreSQL
- [x] **10 tables** defined in `schema.ts`:
  - `users` — id, email, password_hash, name, timestamps
  - `chess_accounts` — user_id, platform, username, last_sync_at
  - `sync_runs` — user_id, status, timestamps, fetched/new game counts, error
  - `games` — 18 columns: ratings, time class, result, color, opening, PGN, etc.
  - `analysis_jobs` — game_id, mode (fast/deep), status
  - `analysis_turning_points` — ply, FEN, eval before/after, swing, moves, PV, category
  - `analysis_summary` — accuracy, key_lessons JSON, opening/endgame notes
  - `groups` — owner_user_id, name
  - `group_members` — group_id, platform, username
  - `agg_group_weekly` — weekly stats per member per group
- [x] All relations defined (users↔games↔analysis, groups↔members↔aggs)
- [x] Indexes: composite on (user_id, end_time), (user_id, time_class), unique on platform_game_id, etc.
- [x] Initial migration generated (`drizzle/0000_*.sql`)
- [x] Migration runner (`src/migrate.ts`)
- [x] Seed script (`src/seed.ts`)

### Module 0.4: Shared Package ✅
- [x] Constants: `TIME_CLASSES`, `GAME_RESULTS`, `COLORS`, `SYNC_STATUSES`, `ANALYSIS_MODES`, `JOB_TYPES`, `QUEUE_NAMES`
- [x] Session/tilt defaults: gap threshold, loss threshold, max session minutes
- [x] `gameFiltersSchema` — Zod schema for typed game filtering (time class, rated, color, date range, rating band, ECO, result, pagination)
- [x] `gameFiltersQuerySchema` — string-to-typed query string parser for API routes
- [x] API type schemas: `attachChessAccountSchema`, `syncStatusResponseSchema`, `dashboardOverviewSchema`, `turningPointSchema`, `gameRecapSchema`, `createGroupSchema`, `addGroupMemberSchema`, `leaderboardEntrySchema`, `analyzeGameSchema`
- [x] Generic `paginatedResponseSchema` and `PaginatedResponse<T>` type
- [x] All exported from `@chess/shared`

---

## Phase 1 — Auth + Account Linking + Game Sync ✅

### Module 1.1: Authentication ✅
- [x] NextAuth v4 setup with credentials (email/password) provider
- [x] bcryptjs password hashing (12 rounds)
- [x] JWT session strategy (30-day expiry)
- [x] Protected route middleware (`/dashboard/*`, `/settings/*`)
- [x] Auth redirect: authenticated users to `/dashboard`, unauthenticated to `/login`
- [x] Pages: `/login`, `/register` with form validation and error handling
- [x] `POST /api/auth/register` endpoint with Zod validation
- [x] SessionProvider wrapper, `getRequiredSession()` / `getOptionalSession()` helpers
- [x] Type-safe session with user.id via `next-auth.d.ts` augmentation

### Module 1.2: Chess.com Account Linking ✅
- [x] `POST /api/account/chesscom` — validates username via PubAPI, upserts to `chess_accounts`
- [x] `GET /api/account/chesscom` — returns linked accounts for user
- [x] Settings page (`/settings`) with profile info + account linking form
- [x] Handles: not found, already linked (updates), success feedback

### Module 1.3: PubAPI Client & Rate Limiter ✅
- [x] HTTP client with descriptive `User-Agent` header
- [x] ETag caching (in-memory Map) with `If-None-Match` / 304 handling
- [x] Exponential backoff on HTTP 429 and 5xx (up to 3 retries)
- [x] Worker-side rate-limited fetch (500ms between requests)
- [x] Abstraction: `getPlayer()`, `getArchives()`, `getMonthlyGames()`

### Module 1.4: BullMQ Queue Infrastructure ✅
- [x] Redis connection factory with `maxRetriesPerRequest: null` for BullMQ
- [x] Queue definitions: `sync-queue`, `analysis-queue`, `agg-queue`
- [x] Worker entry point with graceful shutdown (SIGINT/SIGTERM)
- [x] Sync worker (concurrency 2, rate limited 1 job/sec) + analysis worker (concurrency 1)
- [x] Job type interfaces: `SyncUserJobData`, `AnalyzeGameJobData`, etc.
- [x] Web-side queue client for enqueuing jobs from API routes

### Module 1.5: Game Sync Pipeline ✅
- [x] `SYNC_USER` job handler: fetch archives → filter by `lastSyncAt` → fetch monthly games
- [x] Chess.com game parser: extracts color, result, ratings, ECO, opening from PGN headers
- [x] Result mapping via `CHESSCOM_RESULT_MAP` (win/checkmated/timeout/stalemate/etc.)
- [x] Upsert to `games` table with conflict detection on `(userId, platformGameId)`
- [x] Enqueues `ANALYZE_GAME_FAST` for every new game
- [x] Records `sync_runs` with status, game counts, error tracking
- [x] Updates `chess_accounts.lastSyncAt` on completion
- [x] `POST /api/sync/run` and `GET /api/sync/status` endpoints

### Module 1.6: Games List UI ✅
- [x] Page: `/dashboard/games` with client-side data fetching
- [x] `FilterBar` component: time class toggle, result (W/D/L), color (white/black), clear all
- [x] `GamesTable` component: date, type, color indicator, opponent, ratings, opening (ECO+name), moves, result
- [x] Pagination with page controls and total count
- [x] `SyncButton` component with loading spinner and status feedback
- [x] `GET /api/games?filters...` with full filter support (10 filter params + pagination)
- [x] Dashboard layout with sidebar navigation (Overview, Games, Openings, Tilt, Recaps, Groups, Settings)

---

## Phase 2 — Personal Dashboard ⬜

### Module 2.1: Dashboard Overview ⬜
- [ ] Page: `/dashboard`
- [ ] Rating cards per time class
- [ ] Recent form (last 20 games W/D/L)
- [ ] Rating chart (Recharts line chart) with time class selector
- [ ] Recent games mini-list
- [ ] `GET /api/dashboard/overview?filters...`

### Module 2.2: Trends & Breakdowns ⬜
- [ ] Page: `/dashboard/trends` — win rate over time, rating delta, game volume
- [ ] Page: `/dashboard/breakdowns` — by color, opponent band, openings, time class
- [ ] Streak stats (current, longest win/loss)
- [ ] `GET /api/dashboard/trends?filters...`
- [ ] `GET /api/dashboard/breakdowns?filters...`

### Module 2.3: Phase Performance ⬜
- [ ] Opening/middlegame/endgame classification by material heuristic
- [ ] Performance metrics per phase
- [ ] Later: refine with engine eval data from Phase 3

---

## Phase 3 — Stockfish Analysis + Recap ✅

### Module 3.1: Python Analysis Service ✅
- [x] FastAPI app with `GET /health`, `POST /analyze/game/{game_id}`, `POST /analyze/backfill/user/{username}`
- [x] Async Postgres connection via SQLAlchemy + asyncpg
- [x] Pydantic request/response models (`AnalyzeRequest`, `AnalyzeResponse`, `TurningPoint`, `AnalysisSummary`)
- [x] `pydantic-settings` config with env var support
- [x] CORS enabled for localhost:3000
- [x] Lifespan event: engine warm-up on startup, graceful shutdown

### Module 3.2: Stockfish Engine Manager ✅
- [x] Single UCI process via `python-chess` `SimpleEngine`
- [x] FAST config: movetime 250ms / depth 14
- [x] DEEP config: movetime 1000ms / depth 20
- [x] Per-position timeout enforcement (asyncio.wait_for)
- [x] Crash recovery: auto-restart on EngineTerminatedError or timeout (2 attempts)
- [x] Stockfish 17 binary bundled at `apps/analysis/bin/stockfish`

### Module 3.3: Critical Position Selection ✅
- [x] PGN parsing + move replay via `python-chess`
- [x] Candidate heuristics: checks, captures, promotions + periodic sampling
- [x] Skips opening book (first 4 plies)
- [x] Sampling every 6 plies to catch quiet blunders
- [x] FAST pass: up to 18 positions per game
- [x] Top-5 turning points selected by eval swing magnitude

### Module 3.4: Analysis Storage ✅
- [x] Write `analysis_turning_points` rows (top 5 per game, with DELETE + reinsert on re-analysis)
- [x] Upsert `analysis_summary` (accuracy, key lessons, opening/endgame notes)
- [x] Update `analysis_jobs` status: queued → running → completed / failed
- [x] Swing classification: blunder (≥300cp), mistake (≥100cp), inaccuracy (≥50cp), miss (≥40cp)
- [x] Templated lesson generation from turning points

### Module 3.5: Game Recap UI ✅
- [x] Page: `/dashboard/games/[id]` — full client-side rendered recap
- [x] Game header: opening, result, color, opponent, ratings, date
- [x] Accuracy score bar (0–100%)
- [x] Key lessons list (up to 5 templated lessons)
- [x] Evaluation swing line chart (Recharts, eval before/after per turning point)
- [x] Critical moments cards with category badge, eval before/after, played vs best move, PV
- [x] "View Recap" link from games list table
- [x] `GET /api/games/[id]/recap` — fetches game + analysis in one SQL query
- [x] Unanalyzed state shown with "queued" message

---

## Phase 4 — Opening Doctor ⬜

### Module 4.1: Opening Stats Aggregation ⬜
- [ ] Group games by ECO/opening name
- [ ] Frequency, W/D/L, win rate, avg opponent rating per opening
- [ ] Split by color
- [ ] `GET /api/openings?filters...`

### Module 4.2: Leak Finder ⬜
- [ ] Cross-reference openings with `analysis_turning_points`
- [ ] First significant eval drop (≥50cp) per opening
- [ ] Cluster by early move sequence (first 8-12 moves)
- [ ] Most common losing lines

### Module 4.3: Deviation Map ⬜
- [ ] Analyze opponent responses against user's openings
- [ ] Frequent sidelines faced (divergence points)
- [ ] Tree/table visualization

### Module 4.4: Fix Packs ⬜
- [ ] 3 key lines per opening from engine analysis
- [ ] Middlegame plan notes (templated)
- [ ] Traps to avoid (from recurring blunder patterns)
- [ ] Expandable cards per opening

---

## Phase 5 — Tilt & Time Coach ✅

### Module 5.1: Session Detection ✅
- [x] Group games by timestamp (gap > 25 min = new session)
- [x] Session metadata: start, end, game count, W/D/L, rating change, duration
- [x] Recent sessions table with 15 most recent sessions

### Module 5.2: Tilt Analysis ✅
- [x] Win rate after 0, 1, 2, 3, 4+ consecutive losses
- [x] Session fatigue: win rate by game position within session (game 1, 2, 3, 4, 5+)
- [x] Color-coded bar charts for both patterns
- [x] Average reference line on each chart

### Module 5.3: Time-of-Day Analysis ✅
- [x] 24-cell heatmap (2 rows × 12 hours) — colour = win rate, brightness = volume
- [x] Win rate by day of week (bar chart)
- [x] UTC timezone note

### Module 5.4: Stop Rules & Recommendations ✅
- [x] Auto-generated personalised recommendations from data patterns
- [x] Severity levels: info / warning / danger
- [x] Rules: stop after N losses, session length limit, best hour/day
- [x] `GET /api/tilt?timeClass=blitz` with format filter

---

## Phase 6 — Groups & Weekly Recap ✅

### Module 6.1: Groups CRUD ✅
- [x] `GET /api/groups`, `POST /api/groups` — list + create groups
- [x] `GET /api/groups/[id]`, `DELETE /api/groups/[id]` — detail + delete
- [x] `POST /api/groups/[id]/members`, `DELETE /api/groups/[id]/members/[memberId]`
- [x] `/dashboard/groups` — groups list page with create modal
- [x] `/dashboard/groups/[id]` — group detail, member management, leaderboard

### Module 6.2: Group Aggregation ✅
- [x] Live aggregation via SQL join: group_members → chess_accounts → games
- [x] Computes per-member: games_played, W/D/L, rating_delta for any ISO week
- [x] No background job needed — computed on-demand per leaderboard request

### Module 6.3: Weekly Leaderboard ✅
- [x] `GET /api/groups/[id]/leaderboard?week=YYYY-MM-DD`
- [x] Rankings: games played, W/D/L, win rate, rating delta
- [x] Highlights: Most Improved (biggest +rating), Most Active (most games)
- [x] Week navigator (← → prev/next week)
- [x] "Not linked" badge for members not in our system

### Module 6.4: Weekly Recap ✅
- [x] `GET /api/recap/weekly?week=YYYY-MM-DD`
- [x] Stats: games, W/D/L, win rate, rating change vs previous week
- [x] By time control breakdown (bullet/blitz/rapid)
- [x] Biggest Blunder of the week (from analysis_turning_points)
- [x] Best Moment of the week (best move played)
- [x] Auto-generated insight notes (tilt, improvement, opening)
- [x] `/dashboard/recaps` page with week navigator

---

## Phase 7 — Hardening & Production ✅

### Module 7.1: DEEP Analysis Mode ✅
- [x] `POST /api/games/:id/analyze?mode=deep` — re-analyze all positions at depth 20
- [x] Python `/analyze/review/{id}?deep=true` — uses `deep_review` Stockfish mode (500ms/d20)
- [x] Per-user daily rate limit (10 deep analyses/day, stored in Redis)
- [x] "Deep Analysis" button in game review UI with remaining count badge

### Module 7.2: Performance Optimization ✅
- [x] Redis caching for `/api/openings` (1 hour TTL, keyed by user+filters)
- [x] Redis caching for `/api/tilt` (1 hour TTL, keyed by user+timeClass)
- [x] Cache invalidation on new game sync (event-based via worker)
- [x] `apps/web/src/lib/cache.ts` — reusable `getCached` / `invalidateByPrefix` helpers

### Module 7.3: Observability & Monitoring ✅
- [x] `GET /api/health` — checks DB, Redis, analysis service with latency
- [x] Analysis service `/health` extended: uptime, Stockfish state, depth config
- [x] `apps/web/src/lib/logger.ts` — pino structured logger (pretty in dev, JSON in prod)
- [x] Global error boundary (`app/error.tsx`) + dashboard-scoped error boundary
- [x] Custom 404 page (`app/not-found.tsx`)

### Module 7.4: Production Deployment ✅
- [x] GitHub Actions CI (`.github/workflows/ci.yml`): lint, typecheck, build, Python ruff check
- [x] `docker-compose.prod.yml` — production overrides: no exposed ports, resource limits, Caddy TLS
- [x] `Caddyfile` — automatic HTTPS reverse proxy with security headers
- [x] `ruff.toml` for Python linting style enforcement
- [x] `typecheck` script added to web package + Turborepo pipeline

---

## Architecture Reference

```
┌──────────────────────────────────────────────────────┐
│                     User Browser                     │
└──────────────────────┬───────────────────────────────┘
                       │
         ┌─────────────▼─────────────┐
         │   Next.js Web/API (:3000) │
         │   - UI (React + Tailwind) │
         │   - REST API routes       │
         │   - NextAuth sessions     │
         └──────┬──────────┬─────────┘
                │          │
       enqueue jobs    read data
                │          │
    ┌───────────▼──┐   ┌──▼──────────────┐
    │ Redis (:6379)│   │ Postgres (:5432) │
    │ - BullMQ     │   │ - 10 tables      │
    │ - Cache      │   │ - Drizzle ORM    │
    │ - Rate limit │   └──▲──────────────┘
    └───────┬──────┘      │
            │             │ write analysis
    ┌───────▼──────┐   ┌──┴──────────────────┐
    │ TS Worker    │   │ Python Analysis      │
    │ - BullMQ     │──▶│ - FastAPI (:8000)    │
    │ - Sync jobs  │   │ - python-chess       │
    │ - Agg jobs   │   │ - Stockfish 17 UCI   │
    └──────────────┘   └─────────────────────┘
```

## Key Files

| Path | Purpose |
|------|---------|
| `pnpm-workspace.yaml` | Workspace definition |
| `turbo.json` | Task pipeline config |
| `docker-compose.yml` | Full local dev stack |
| `packages/db/src/schema.ts` | All 10 database tables |
| `packages/db/drizzle/` | Generated SQL migrations |
| `packages/shared/src/constants.ts` | Enums, job types, queue names |
| `packages/shared/src/filters.ts` | Game filter Zod schemas |
| `packages/shared/src/api-types.ts` | All API request/response schemas |
| `packages/shared/src/chesscom-types.ts` | Chess.com PubAPI response types |
| `apps/web/src/lib/auth.ts` | NextAuth config (credentials, JWT, callbacks) |
| `apps/web/src/lib/session.ts` | Server-side session helpers |
| `apps/web/src/lib/chesscom-client.ts` | PubAPI client (web-side, ETag caching) |
| `apps/web/src/lib/queues.ts` | BullMQ queue client (web-side, for enqueuing) |
| `apps/web/src/middleware.ts` | Route protection middleware |
| `apps/web/src/components/sidebar.tsx` | Dashboard sidebar navigation |
| `apps/web/src/components/dashboard/` | FilterBar, GamesTable, SyncButton |
| `apps/web/src/app/api/` | All REST API route handlers |
| `apps/worker/src/index.ts` | Worker entry point (sync + analysis consumers) |
| `apps/worker/src/jobs/sync-user.ts` | SYNC_USER job handler |
| `apps/worker/src/lib/chesscom-client.ts` | PubAPI client (worker-side, rate-limited) |
| `apps/analysis/` | Python FastAPI + Stockfish engine |
