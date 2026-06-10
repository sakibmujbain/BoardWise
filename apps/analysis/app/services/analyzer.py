import chess
import chess.engine
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models.schemas import AnalysisMode, AnalysisSummary, AnalyzeResponse, TurningPoint
from ..services.engine import engine_manager, score_to_cp
from ..services.position_selector import select_positions_for_deep, select_positions_for_fast


def categorize_swing(swing_cp: int) -> str:
    """Classify the severity of an eval drop."""
    abs_swing = abs(swing_cp)
    if abs_swing >= 300:
        return "blunder"
    if abs_swing >= 100:
        return "mistake"
    if abs_swing >= 50:
        return "inaccuracy"
    return "miss"


def generate_lessons(turning_points: list[TurningPoint], opening_name: str | None) -> list[str]:
    """Generate templated lessons from turning points."""
    lessons = []

    blunders = [tp for tp in turning_points if tp.category == "blunder"]
    mistakes = [tp for tp in turning_points if tp.category == "mistake"]

    if blunders:
        worst = max(blunders, key=lambda t: abs(t.swing_cp))
        move_num = (worst.ply // 2) + 1
        lessons.append(
            f"Move {move_num}: Critical blunder ({worst.played_move_uci}). "
            f"Best was {worst.best_move_uci} ({worst.swing_cp:+d} cp swing)."
        )

    if mistakes:
        lessons.append(
            f"You made {len(mistakes)} mistake{'s' if len(mistakes) > 1 else ''} this game. "
            "Focus on calculating forcing moves before playing."
        )

    if not turning_points:
        lessons.append("Solid game — no major evaluation swings detected.")
    elif len(turning_points) >= 3:
        lessons.append("Multiple turning points detected. Review each carefully in analysis.")

    if opening_name:
        early_tp = [tp for tp in turning_points if tp.ply <= 20]
        if early_tp:
            lessons.append(f"You deviated from optimal play early in the {opening_name}.")

    return lessons[:5]


def compute_accuracy(evals_before: list[int], evals_after: list[int]) -> float:
    """
    Approximate accuracy as % of positions where player didn't drop eval significantly.
    """
    if not evals_before:
        return 0.0
    good = sum(1 for b, a in zip(evals_before, evals_after) if (b - a) < 50)
    return round((good / len(evals_before)) * 100, 1)


async def analyze_game(
    game_id: str,
    pgn: str,
    mode: AnalysisMode,
    opening_name: str | None,
    player_color: str,
    db: AsyncSession,
) -> AnalyzeResponse:
    """Full analysis pipeline for one game."""

    # Mark job as running
    await db.execute(
        text("""
            UPDATE analysis_jobs
            SET status = 'running'
            WHERE game_id = :game_id AND mode = :mode AND status = 'queued'
        """),
        {"game_id": game_id, "mode": mode.value},
    )
    await db.commit()

    try:
        if mode == AnalysisMode.FAST:
            candidates = select_positions_for_fast(
                pgn,
                max_positions=settings.fast_max_positions,
            )
        else:
            # For DEEP: re-analyze existing turning points
            existing = await db.execute(
                text(
                    "SELECT ply, fen, played_move_uci, swing_cp FROM analysis_turning_points WHERE game_id = :gid"
                ),
                {"gid": game_id},
            )
            rows = existing.fetchall()
            candidates = [
                {
                    "ply": r.ply,
                    "fen": r.fen,
                    "move_uci": r.played_move_uci,
                    "board_before": chess.Board(r.fen),
                    "swing_cp": r.swing_cp,
                }
                for r in rows
            ]
            candidates = select_positions_for_deep(candidates, settings.deep_max_positions)

        turning_points: list[TurningPoint] = []
        evals_before_list: list[int] = []
        evals_after_list: list[int] = []

        for candidate in candidates:
            board: chess.Board = candidate.get("board_before") or chess.Board(candidate["fen"])
            move_uci: str = candidate["move_uci"]

            try:
                move = chess.Move.from_uci(move_uci)
            except Exception:
                continue

            # Eval BEFORE the move
            info_before = await engine_manager.analyze_position(
                board, mode=mode.value, timeout=settings.position_timeout_sec
            )
            if info_before is None:
                continue

            score_before = info_before.get("score")
            if score_before is None:
                continue

            eval_before = score_to_cp(score_before.relative, board.turn)

            # Make the move
            board_after = board.copy()
            board_after.push(move)

            # Eval AFTER the move
            info_after = await engine_manager.analyze_position(
                board_after, mode=mode.value, timeout=settings.position_timeout_sec
            )
            if info_after is None:
                continue

            score_after = info_after.get("score")
            if score_after is None:
                continue

            # Negate because turn switched
            eval_after = -score_to_cp(score_after.relative, board_after.turn)

            swing = eval_before - eval_after  # positive = player lost eval
            evals_before_list.append(eval_before)
            evals_after_list.append(eval_after)

            # Extract best move
            best_move_info = info_before.get("pv", [])
            best_move_uci = best_move_info[0].uci() if best_move_info else move_uci

            # Build PV string (top 4 moves)
            pv_str = " ".join(m.uci() for m in best_move_info[:4]) if best_move_info else None

            if abs(swing) >= 40:  # only record meaningful swings
                turning_points.append(
                    TurningPoint(
                        ply=candidate["ply"],
                        fen=candidate["fen"],
                        eval_before_cp=eval_before,
                        eval_after_cp=eval_after,
                        swing_cp=swing,
                        played_move_uci=move_uci,
                        best_move_uci=best_move_uci,
                        best_line_pv=pv_str,
                        category=categorize_swing(swing),
                    )
                )

        # Keep top 5 by absolute swing
        turning_points.sort(key=lambda t: abs(t.swing_cp), reverse=True)
        turning_points = turning_points[:5]

        accuracy = compute_accuracy(evals_before_list, evals_after_list)
        lessons = generate_lessons(turning_points, opening_name)

        summary = AnalysisSummary(
            accuracy_like=accuracy,
            key_lessons=lessons,
            opening_note=f"Opened with {opening_name}" if opening_name else None,
            endgame_note=None,
        )

        # Persist to DB
        await _save_results(game_id, mode, turning_points, summary, db)

        return AnalyzeResponse(
            game_id=game_id,
            mode=mode,
            turning_points=turning_points,
            summary=summary,
            positions_analyzed=len(candidates),
            status="completed",
        )

    except Exception as e:
        try:
            await db.rollback()
            await db.execute(
                text("""
                    INSERT INTO analysis_jobs (id, game_id, mode, status, error)
                    VALUES (gen_random_uuid(), :gid, :mode, 'failed', :err)
                    ON CONFLICT (game_id, mode) DO UPDATE
                      SET status = 'failed', error = :err
                """),
                {"err": str(e)[:500], "gid": game_id, "mode": mode.value},
            )
            await db.commit()
        except Exception:
            pass
        raise


async def _save_results(
    game_id: str,
    mode: AnalysisMode,
    turning_points: list[TurningPoint],
    summary: AnalysisSummary,
    db: AsyncSession,
) -> None:
    import json

    # Clear old turning points (replace on re-analysis)
    await db.execute(
        text("DELETE FROM analysis_turning_points WHERE game_id = :gid"),
        {"gid": game_id},
    )

    if turning_points:
        await db.execute(
            text("""
                INSERT INTO analysis_turning_points
                  (id, game_id, ply, fen, eval_before_cp, eval_after_cp, swing_cp,
                   played_move_uci, best_move_uci, best_line_pv, category)
                VALUES (gen_random_uuid(), :game_id, :ply, :fen, :ebc, :eac, :scp,
                        :pm, :bm, :pv, :cat)
            """),
            [
                {
                    "game_id": game_id,
                    "ply": tp.ply,
                    "fen": tp.fen,
                    "ebc": tp.eval_before_cp,
                    "eac": tp.eval_after_cp,
                    "scp": tp.swing_cp,
                    "pm": tp.played_move_uci,
                    "bm": tp.best_move_uci,
                    "pv": tp.best_line_pv,
                    "cat": tp.category,
                }
                for tp in turning_points
            ],
        )

    # Upsert summary — use cast() to avoid :: conflicting with SQLAlchemy :param syntax
    await db.execute(
        text("""
            INSERT INTO analysis_summary (game_id, accuracy_like, key_lessons, opening_note, endgame_note)
            VALUES (:gid, :acc, cast(:lessons as jsonb), :on, :en)
            ON CONFLICT (game_id) DO UPDATE
              SET accuracy_like = EXCLUDED.accuracy_like,
                  key_lessons = EXCLUDED.key_lessons,
                  opening_note = EXCLUDED.opening_note,
                  endgame_note = EXCLUDED.endgame_note
        """),
        {
            "gid": game_id,
            "acc": summary.accuracy_like,
            "lessons": json.dumps(summary.key_lessons),
            "on": summary.opening_note,
            "en": summary.endgame_note,
        },
    )

    # Upsert analysis_job as completed (insert if missing, update if exists)
    await db.execute(
        text("""
            INSERT INTO analysis_jobs (id, game_id, mode, status, finished_at)
            VALUES (gen_random_uuid(), :gid, :mode, 'completed', now())
            ON CONFLICT (game_id, mode) DO UPDATE
              SET status = 'completed', finished_at = now()
        """),
        {"gid": game_id, "mode": mode.value},
    )

    await db.commit()
