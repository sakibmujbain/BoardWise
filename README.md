<div align="center">

# ♞ BoardWise

### Understand your chess. Deeply.

Turn your Chess.com history into a personal analytics coach — Stockfish-graded game reviews, an interactive "find the better move" tour, AI commentary, tilt detection, opponent scouting, and group leaderboards.

[![Next.js](https://img.shields.io/badge/Next.js-App_Router-000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Stockfish](https://img.shields.io/badge/Stockfish-17-769656?logo=chessdotcom&logoColor=white)](https://stockfishchess.org)

[**Live demo →**](https://boardwise.sakibmujbain.me)

</div>

---

## Overview

BoardWise links to your Chess.com account, syncs your entire game history, and analyzes it with the **Stockfish 17** engine to answer the question rating graphs never do: *why* you win and lose. It's a TypeScript + Python monorepo running entirely on free-tier infrastructure (Vercel · Neon · Upstash · Hugging Face Spaces).

The flagship feature is a **Chess.com-style Game Review**: every move is graded (brilliant → blunder), then a guided **Key Moments tour** walks you to each turning point, *hides the engine's answer*, and asks you to find the better move on the board — recalculating what your accuracy *would have been* if you had.

---

## Features

### 📊 Personal analytics
- **Dashboard** — ratings per time control, W/D/L, recent form, current streak, and a rating-trend chart.
- **Trends** — win rate by week and month, longest win/loss streaks.
- **Breakdowns** — performance sliced by color, time class, opponent rating band, and game phase (opening / middlegame / endgame).
- **Openings** — your repertoire with win rates, recency-weighted scores, and per-opening "leak" detection (the move where your eval first drops).

### 🔍 Game Review & the Key Moments tour
- **Per-move classification** from Stockfish (brilliant, best, excellent, good, inaccuracy, mistake, blunder) with an eval graph and accuracy for **both** players (Lichess/CAPS2-style win-percentage formula).
- **Key Moments tour** — a guided walkthrough of the game's turning points. At each mistake the answer is hidden; you play the better move on the board (drag or tap), get a progressive **hint ladder** instead of the solution, and earn an **adjusted accuracy** score showing what you were capable of.
- **Deep Analysis** — re-run any game at depth 20 on demand.
- **Blunder / Weakness Drill** — your most-repeated mistakes served back as puzzles.

### 🤖 AI Coach
- Streams natural-language explanations while **driving the board** — jumping to positions, drawing arrows, and highlighting squares mid-sentence via an inline command protocol.
- Switchable personas (tactical / opening / positional / full), message bookmarks, and a "what if I'd played the better move?" shortcut. Bring your own AI provider key, or use the server default.

### 🧘 Tilt & Time Coach
- Detects your **tilt signature** — how win rate collapses after consecutive losses and as a session drags on — and surfaces personalized **Smart Stop Rules** (when to quit, your best hour, your strongest day).

### 🎯 Opponent Scout
- Scout any Chess.com player: BoardWise pulls their recent games, runs them through Stockfish, and reports favorite openings, blunder habits, and the phase where they fall apart — then an **AI battle plan** plus a weakness drill and prep chat.

### 👥 Groups & social
- Create groups with **weekly leaderboards** (games played, rating swings), an awards grid, a tilt leaderboard, and one-click scouting of members.
- **Match Recaps** — automated weekly summaries of how you've been playing.

---

## Architecture

A pnpm + Turborepo monorepo with three runtime services over a shared Postgres database.

```mermaid
flowchart LR
    U[User] --> W["Web · Next.js<br/>(Vercel)"]
    W -->|"queue rows"| DB[("PostgreSQL<br/>Neon")]
    W <-->|"cache"| R[("Redis<br/>Upstash")]
    WK["Worker · DB-polling<br/>(HF Spaces)"] -->|"FOR UPDATE SKIP LOCKED"| DB
    WK -->|"sync"| CC["Chess.com PubAPI"]
    WK -->|"HTTP"| AN["Analysis · FastAPI + Stockfish 17<br/>(HF Spaces)"]
    AN -->|"per-ply evals"| DB
    W -->|"stream"| AI["AI provider"]
```

**Design highlight — no Redis queue.** Instead of BullMQ holding idle Redis connections (which burned the Upstash free tier), the worker polls three Postgres tables for queued work using `FOR UPDATE SKIP LOCKED` for atomic, race-free claims. Redis is used purely as a response cache. This keeps the whole system inside free-tier limits while staying horizontally scalable.

| Service | Stack | Role | Hosted on |
|---------|-------|------|-----------|
| `apps/web` | Next.js (App Router, RSC), Tailwind v4, NextAuth | UI + REST API | Vercel |
| `apps/worker` | TypeScript, postgres.js | DB-polling job runner: game sync, analysis & opponent jobs | HF Spaces |
| `apps/analysis` | Python 3.11, FastAPI, python-chess, Stockfish 17 | Engine evaluation & game review | HF Spaces |
| `packages/db` | Drizzle ORM | Schema + migrations | — |
| `packages/shared` | TypeScript, Zod | Shared types, constants, filters | — |

---

## Tech stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js (App Router), React, Tailwind CSS v4, Recharts, react-chessboard, chess.js |
| Backend API | Next.js Route Handlers |
| Auth | NextAuth.js (credentials + JWT, bcrypt) |
| Jobs | Postgres-polling worker (`FOR UPDATE SKIP LOCKED`) — no message broker |
| Database | PostgreSQL 16 + Drizzle ORM |
| Cache | Redis (response cache only) |
| Engine analysis | Python 3.11, FastAPI, python-chess, Stockfish 17 |
| Tooling | pnpm workspaces, Turborepo, ESLint, Prettier, Ruff |

---

## Getting started

### Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| **Node.js** | ≥ 20 (22 recommended) | via [nvm](https://github.com/nvm-sh/nvm) |
| **pnpm** | ≥ 8 | `npm install -g pnpm` |
| **Docker** + Compose | 24 / 2.20+ | for local Postgres + Redis |
| **Python** | ≥ 3.11 | *optional* — analysis service only |
| **Stockfish** | 17 (16 OK) | *optional* — analysis service only |

> The dashboard and game sync run **without** Python or Stockfish. The analysis service is only needed for engine evaluation, game review, and opponent scouting.

<details>
<summary>Installing Stockfish</summary>

```bash
# Ubuntu/Debian
sudo apt update && sudo apt install -y stockfish

# macOS
brew install stockfish

# Windows — download from https://stockfishchess.org/download/ and note the .exe path
```
</details>

### 1. Clone & install

```bash
git clone https://github.com/sakibmujbain/BoardWise.git
cd BoardWise
pnpm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

```env
# PostgreSQL & Redis — leave as-is for the Docker setup below
DATABASE_URL=postgresql://chess:chess@localhost:5432/chess
REDIS_URL=redis://localhost:6379

# NextAuth — change the secret before deploying (openssl rand -base64 32)
NEXTAUTH_SECRET=change-me-to-a-long-random-string
NEXTAUTH_URL=http://localhost:3000

# Analysis service (optional — engine features only)
ANALYSIS_SERVICE_URL=http://localhost:8000
STOCKFISH_PATH=/usr/games/stockfish

# Chess.com PubAPI — include a contact email for polite usage
CHESSCOM_USER_AGENT="BoardWise/1.0 (your-email@example.com)"

# AI Coach (optional) — server-side default key; users can also bring their own
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
```

Then propagate the env to the workspaces that need it:

```bash
cp .env apps/web/.env.local
cp .env apps/worker/.env
cp .env packages/db/.env
```

### 3. Start infrastructure & migrate

```bash
docker compose up postgres redis -d   # PostgreSQL 16 + Redis 7
pnpm db:migrate                        # create tables
pnpm db:seed                           # optional: dev@boardwise.local test user
```

### 4. Run

```bash
# Terminal 1 — web app  → http://localhost:3000
pnpm --filter @chess/web dev

# Terminal 2 — background worker (polls Postgres for sync/analysis/opponent jobs)
pnpm --filter @chess/worker dev

# Terminal 3 — analysis service (optional, engine features)
cd apps/analysis
python3 -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 5. Use it

1. Open **http://localhost:3000**, create an account, and log in.
2. Go to **Settings** → enter your **Chess.com username** → **Link**.
3. Open **Games** → **Sync** (watch Terminal 2 for progress).
4. Open any game → **Start Review** to launch the Key Moments tour.

---

## Project structure

```
boardwise/
├── apps/
│   ├── web/              Next.js — UI + REST API (port 3000)
│   ├── worker/           DB-polling job runner (sync, analysis, opponent)
│   └── analysis/         Python FastAPI + Stockfish 17 (port 8000)
├── packages/
│   ├── db/               Drizzle ORM schema + migrations
│   └── shared/           Shared TypeScript types, Zod schemas, constants
├── docker-compose.yml        local PostgreSQL + Redis
├── docker-compose.prod.yml   production overrides (Caddy, resource limits)
├── turbo.json                Turborepo pipeline
└── pnpm-workspace.yaml
```

## Common scripts

| Command | What it does |
|---------|--------------|
| `pnpm dev` | Run all apps via Turborepo |
| `pnpm build` | Build all workspaces |
| `pnpm lint` | Lint everything |
| `pnpm db:migrate` | Apply database migrations |
| `pnpm db:seed` | Seed a dev user |
| `pnpm db:studio` | Open Drizzle Studio |

---

## Deployment

Production runs across managed free tiers:

- **Web** → Vercel (auto-deploys on push to `main`).
- **Worker** & **Analysis** → Hugging Face Spaces (Docker, port 7860).
- **Database** → Neon (serverless Postgres).
- **Cache** → Upstash (serverless Redis).

A `docker-compose.prod.yml` with a Caddy reverse proxy and resource limits is included for self-hosting the full stack on a single host.

---

## Troubleshooting

<details>
<summary><b>Games don't appear after syncing</b></summary>

Make sure the **worker** (Terminal 2) is running — the web app only inserts a queued `sync_runs` row; the worker polls Postgres and does the actual import.
</details>

<details>
<summary><b><code>pnpm db:migrate</code> — connection refused</b></summary>

The database container isn't ready. Check `docker compose ps` shows postgres `(healthy)`, then retry.
</details>

<details>
<summary><b>Port 3000 or 5432 already in use</b></summary>

```bash
kill $(lsof -t -i:3000)                 # free port 3000
# or remap Postgres in docker-compose.yml:  "5433:5432"  and update DATABASE_URL
```
</details>

<details>
<summary><b>Analysis / game review never completes</b></summary>

The analysis service (Terminal 3) must be running and reachable at `ANALYSIS_SERVICE_URL`, with Stockfish installed at `STOCKFISH_PATH`.
</details>

---

## License & credits

Built by **Sakib Mujbain**. Game data via the [Chess.com Public API](https://www.chess.com/news/view/published-data-api); engine analysis by [Stockfish](https://stockfishchess.org). © 2026 Sakib Mujbain.
