"""
Opponent analysis FastAPI router.

POST /analyze/opponent/{username}  — receive PGNs, run Stockfish in background
GET  /analyze/opponent/{username}/status — return DB status for polling
"""

from fastapi import APIRouter, BackgroundTasks, Depends
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import AsyncSessionLocal, get_db
from ..services.opponent_analyzer import run_opponent_analysis

router = APIRouter(prefix="/analyze/opponent", tags=["opponent"])


class OpponentAnalyzeRequest(BaseModel):
    platform: str = "chesscom"
    pgns: list[str]
    player_colors: list[str]  # 'white' or 'black' — opponent's color in each game


@router.post("/{username}")
async def analyze_opponent_endpoint(
    username: str,
    request: OpponentAnalyzeRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """
    Accept list of opponent PGNs, run Stockfish analysis as background task.
    Returns immediately with status='queued'. Poll /status to check progress.
    """
    # Ensure profile row exists. Set 'running' (not 'queued') — the worker has
    # already claimed this job by setting 'queued'→'running'; resetting to 'queued'
    # here would let the DB-polling worker re-claim and double-submit.
    await db.execute(
        text("""
            INSERT INTO opponent_profiles (platform, username, stockfish_status)
            VALUES (:platform, lower(:username), 'running')
            ON CONFLICT (platform, username) DO UPDATE
              SET stockfish_status = 'running',
                  stockfish_error  = NULL,
                  updated_at       = NOW()
        """),
        {"platform": request.platform, "username": username},
    )
    await db.commit()

    async def _run():
        async with AsyncSessionLocal() as session:
            await run_opponent_analysis(
                username=username,
                platform=request.platform,
                pgns=request.pgns,
                player_colors=request.player_colors,
                db=session,
            )

    background_tasks.add_task(_run)

    return {
        "status": "queued",
        "username": username.lower(),
        "games_submitted": len(request.pgns),
        "message": "Stockfish analysis started. Poll /status to check progress.",
    }


@router.get("/{username}/status")
async def opponent_status_endpoint(
    username: str,
    platform: str = "chesscom",
    db: AsyncSession = Depends(get_db),
):
    """Return current Stockfish analysis status for an opponent profile."""
    result = await db.execute(
        text("""
            SELECT stockfish_status, stockfish_games_analyzed,
                   last_stockfish_at, stockfish_error
            FROM opponent_profiles
            WHERE lower(username) = lower(:uname) AND platform = :platform
        """),
        {"uname": username, "platform": platform},
    )
    row = result.fetchone()
    if not row:
        return {"status": "not_found"}

    return {
        "status": row.stockfish_status,
        "games_analyzed": row.stockfish_games_analyzed,
        "last_analyzed_at": row.last_stockfish_at.isoformat() if row.last_stockfish_at else None,
        "error": row.stockfish_error,
    }
