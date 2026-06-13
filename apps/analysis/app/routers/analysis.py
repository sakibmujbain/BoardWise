from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..models.schemas import AnalysisMode, AnalyzeRequest, AnalyzeResponse
from ..services.analyzer import analyze_game
from ..services.reviewer import review_game

router = APIRouter(prefix="/analyze", tags=["analysis"])


async def _get_game(game_id: str, db: AsyncSession):
    result = await db.execute(
        text("SELECT id, pgn, opening_name, color, result FROM games WHERE id = :id"),
        {"id": game_id},
    )
    row = result.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Game {game_id} not found")
    if not row.pgn or not row.pgn.strip():
        raise HTTPException(status_code=422, detail="Game has no PGN stored")
    return row


@router.post("/game/{game_id}", response_model=AnalyzeResponse)
async def analyze_game_endpoint(
    game_id: str,
    request: AnalyzeRequest = AnalyzeRequest(),
    db: AsyncSession = Depends(get_db),
):
    """Analyze a single game synchronously. For production use BullMQ worker instead."""
    game = await _get_game(game_id, db)

    # Ensure analysis_job row exists and is reset to queued.
    # ON CONFLICT DO NOTHING would leave a completed/failed row intact, causing
    # the subsequent UPDATE (WHERE status='queued') in analyze_game to match nothing.
    await db.execute(
        text("""
            INSERT INTO analysis_jobs (id, game_id, mode, status)
            VALUES (gen_random_uuid(), :gid, :mode, 'queued')
            ON CONFLICT (game_id, mode) DO UPDATE
              SET status = 'queued', error = NULL, finished_at = NULL
        """),
        {"gid": game_id, "mode": request.mode.value},
    )
    await db.commit()

    result = await analyze_game(
        game_id=game_id,
        pgn=game.pgn,
        mode=request.mode,
        opening_name=game.opening_name,
        player_color=game.color,
        db=db,
    )
    return result


@router.post("/review/{game_id}")
async def review_game_endpoint(
    game_id: str,
    deep: bool = False,
    db: AsyncSession = Depends(get_db),
):
    """
    Full game review: analyze every position, classify every move.
    Pass ?deep=true for higher depth (slower, more accurate).
    """
    game = await _get_game(game_id, db)
    engine_mode = "deep_review" if deep else "review"

    result = await review_game(
        game_id=game_id,
        pgn=game.pgn,
        opening_name=game.opening_name,
        player_color=game.color,
        db=db,
        mode=engine_mode,
    )
    depth = 20 if deep else 16
    return {
        "game_id": game_id,
        "positions_analyzed": result["positions_analyzed"],
        # Include the derived turning points so callers (and the worker log) see
        # the real count instead of always reporting 0.
        "turning_points": result["turning_points"],
        "mode": "deep" if deep else "standard",
        "depth": depth,
        "status": "completed",
    }


@router.post("/backfill/user/{username}")
async def backfill_user(
    username: str,
    background_tasks: BackgroundTasks,
    mode: AnalysisMode = AnalysisMode.FAST,
    db: AsyncSession = Depends(get_db),
):
    """Queue analysis for all unanalyzed games for a user. Admin/dev endpoint."""
    result = await db.execute(
        text("""
            SELECT g.id FROM games g
            LEFT JOIN analysis_summary asm ON asm.game_id = g.id
            JOIN chess_accounts ca ON ca.user_id = g.user_id AND ca.platform = 'chesscom'
            WHERE ca.username ILIKE :username
              AND asm.game_id IS NULL
              AND g.pgn IS NOT NULL
            LIMIT 100
        """),
        {"username": username},
    )
    game_ids = [r.id for r in result.fetchall()]

    if not game_ids:
        return {"message": "No unanalyzed games found", "count": 0}

    async def run_backfill():
        from ..database import AsyncSessionLocal

        for gid in game_ids:
            async with AsyncSessionLocal() as session:
                try:
                    game = await session.execute(
                        text("SELECT id, pgn, opening_name, color FROM games WHERE id = :id"),
                        {"id": gid},
                    )
                    row = game.fetchone()
                    if row and row.pgn:
                        await session.execute(
                            text("""
                                INSERT INTO analysis_jobs (id, game_id, mode, status)
                                VALUES (gen_random_uuid(), :gid, :mode, 'queued')
                                ON CONFLICT (game_id, mode) DO UPDATE
                                  SET status = 'queued', error = NULL, finished_at = NULL
                            """),
                            {"gid": gid, "mode": mode.value},
                        )
                        await session.commit()
                        await analyze_game(
                            game_id=gid,
                            pgn=row.pgn,
                            mode=mode,
                            opening_name=row.opening_name,
                            player_color=row.color,
                            db=session,
                        )
                except Exception as e:
                    print(f"[backfill] Failed game {gid}: {e}")

    background_tasks.add_task(run_backfill)
    return {"message": f"Backfill started for {len(game_ids)} games", "count": len(game_ids)}
