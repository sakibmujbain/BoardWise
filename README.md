# BoardWise

> Personal chess analytics dashboard powered by Chess.com PubAPI and Stockfish 17 engine analysis.

**Features:** Personal dashboard · Opening Doctor · Tilt & Time Coach · Match Recap Bot · Friends/Group Leaderboard

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Clone & Install](#2-clone--install)
3. [Environment Variables](#3-environment-variables)
4. [Start Infrastructure (Docker)](#4-start-infrastructure-docker)
5. [Database Setup](#5-database-setup)
6. [Run the App](#6-run-the-app)
7. [Using the App](#7-using-the-app)
8. [Project Structure](#8-project-structure)
9. [Stopping Everything](#9-stopping-everything)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Prerequisites

Install the following on your machine before anything else.

### Required

| Tool | Version | Install |
|------|---------|---------|
| **Node.js** | v20 or higher (v22 recommended) | https://nodejs.org or use [nvm](https://github.com/nvm-sh/nvm) |
| **pnpm** | v8 or higher | `npm install -g pnpm` |
| **Docker** | v24 or higher | https://docs.docker.com/get-docker/ |
| **Docker Compose** | v2.20 or higher | Included with Docker Desktop |

### Optional (for the Python analysis service)

| Tool | Version | Install |
|------|---------|---------|
| **Python** | v3.11 or higher | https://www.python.org or use [pyenv](https://github.com/pyenv/pyenv) |
| **Stockfish** | v17 (v16 acceptable) | See [Stockfish install](#stockfish-install) below |

> **Note:** You can run Phases 0–2 (dashboard + game sync) without Python or Stockfish. The analysis service is only needed for game analysis and engine evaluation features (Phase 3+).

### Stockfish Install

**Ubuntu/Debian:**
```bash
sudo apt update && sudo apt install -y stockfish
```

**macOS:**
```bash
brew install stockfish
```

**Windows:**
Download from https://stockfishchess.org/download/ and note the path to the `.exe`.

---

## 2. Clone & Install

```bash
# Clone the repository
git clone https://github.com/YOUR_USERNAME/boardwise.git
cd boardwise

# Install all workspace dependencies (web + worker + packages)
pnpm install
```

---

## 3. Environment Variables

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

Open `.env` and edit:

```env
# PostgreSQL — leave as-is if using the Docker setup below
DATABASE_URL=postgresql://chess:chess@localhost:5432/chess

# Redis — leave as-is if using the Docker setup below
REDIS_URL=redis://localhost:6379

# NextAuth — MUST change NEXTAUTH_SECRET before any deployment
NEXTAUTH_SECRET=change-me-to-a-long-random-string
NEXTAUTH_URL=http://localhost:3000

# Python analysis service (only needed for Phase 3+ features)
ANALYSIS_SERVICE_URL=http://localhost:8000

# Stockfish binary path (only needed for analysis service)
# Linux:   /usr/games/stockfish
# macOS:   /opt/homebrew/bin/stockfish
# Windows: C:\path\to\stockfish.exe
STOCKFISH_PATH=/usr/games/stockfish

# Chess.com PubAPI — add your contact email for polite usage
CHESSCOM_USER_AGENT="BoardWise/1.0 (your-email@example.com)"
```

> **Generate a secure `NEXTAUTH_SECRET`:**
> ```bash
> openssl rand -base64 32
> ```

Next, copy the `.env` into the apps that need it:

```bash
cp .env apps/web/.env.local
cp .env apps/worker/.env
cp .env packages/db/.env
```

---

## 4. Start Infrastructure (Docker)

This starts **PostgreSQL 16** and **Redis 7** as background containers:

```bash
docker compose up postgres redis -d
```

Verify both are healthy (should show `(healthy)` status):

```bash
docker compose ps
```

Expected output:
```
NAME               IMAGE                STATUS
chess-postgres-1   postgres:16-alpine   Up X seconds (healthy)
chess-redis-1      redis:7-alpine       Up X seconds (healthy)
```

---

## 5. Database Setup

Run the migrations to create all tables:

```bash
pnpm db:migrate
```

Optionally seed a test user (`dev@boardwise.local`):

```bash
pnpm db:seed
```

---

## 6. Run the App

You need **two terminal windows** — one for the web server, one for the background worker.

### Terminal 1 — Next.js Web App

```bash
pnpm --filter @chess/web dev
```

The app will be available at **http://localhost:3000**

### Terminal 2 — BullMQ Worker (game sync jobs)

```bash
pnpm --filter @chess/worker dev
```

The worker processes game sync and analysis jobs from the Redis queue.

### Terminal 3 — Python Analysis Service *(optional — Phase 3+ only)*

```bash
cd apps/analysis

# Create a virtual environment
python3 -m venv .venv
source .venv/bin/activate         # Linux/macOS
# .venv\Scripts\activate          # Windows

# Install dependencies
pip install -r requirements.txt

# Start the service
uvicorn app.main:app --reload --port 8000
```

---

## 7. Using the App

1. Open **http://localhost:3000**
2. Click **Get Started** and create an account
3. Log in and go to **Settings**
4. Enter your **Chess.com username** and click **Link**
5. Go to **Games** and click **Sync Games**
6. Your games will import in the background (watch Terminal 2 for progress)
7. Once synced, browse your games with filters (time class, result, color, opening)

---

## 8. Project Structure

```
boardwise/
├── apps/
│   ├── web/              Next.js 16 — UI + REST API (port 3000)
│   ├── worker/           BullMQ consumers — sync & analysis jobs
│   └── analysis/         Python FastAPI + Stockfish engine (port 8000)
├── packages/
│   ├── db/               Drizzle ORM schema + migrations
│   └── shared/           Shared TypeScript types, Zod schemas, constants
├── docker-compose.yml    PostgreSQL + Redis containers
├── .env.example          Environment variable template
├── BUILD_TRACKER.md      Phase-by-phase build progress
└── pnpm-workspace.yaml   Monorepo workspace config
```

---

## 9. Stopping Everything

```bash
# Stop the Next.js server: Ctrl+C in Terminal 1
# Stop the worker:         Ctrl+C in Terminal 2
# Stop the analysis:       Ctrl+C in Terminal 3

# Stop Docker containers (keeps your data)
docker compose down

# Stop Docker containers AND delete all data (full reset)
docker compose down -v
```

---

## 10. Troubleshooting

### `pnpm install` fails
Make sure Node.js is v20+:
```bash
node --version   # must be >= 20
```
If using nvm: `nvm install 22 && nvm use 22`

### `docker compose up` fails
Make sure Docker Desktop is running (check system tray), then retry.

### `pnpm db:migrate` — connection refused
The database container isn't ready yet. Wait a few seconds and retry:
```bash
docker compose ps   # check postgres shows (healthy)
pnpm db:migrate
```

### `Module not found: Can't resolve 'zod'` or similar
A new dependency was added. Re-run install and restart the dev server:
```bash
pnpm install
# Then restart Terminal 1
```

### Port 3000 already in use
```bash
# Kill whatever is on port 3000
kill $(lsof -t -i:3000)
# Or run on a different port
pnpm --filter @chess/web dev -- --port 3001
```

### Port 5432 already in use (local PostgreSQL conflict)
Either stop your local Postgres service, or change the Docker port mapping in `docker-compose.yml`:
```yaml
ports:
  - "5433:5432"   # use 5433 on host instead
```
Then update `DATABASE_URL` in `.env` to use `localhost:5433`.

### Games not appearing after sync
Make sure the **worker** (Terminal 2) is running — it's the one that processes sync jobs from the Redis queue. The web server only enqueues the job; the worker does the actual work.

### Chess.com username not found
Chess.com usernames are case-insensitive but must exist. Try searching at https://www.chess.com/member/USERNAME to confirm.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 16, React, Tailwind CSS |
| Backend API | Next.js Route Handlers |
| Auth | NextAuth v4 (credentials + JWT) |
| Job Queue | BullMQ + Redis 7 |
| Database | PostgreSQL 16 + Drizzle ORM |
| Analysis | Python 3.12, FastAPI, python-chess, Stockfish 17 |
| Package Manager | pnpm v10 (monorepo) |
| Task Runner | Turborepo |
