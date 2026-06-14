"""
Opponent Analyzer — Phase 8.

Runs the opponent's games through Stockfish to detect recurring tactical
patterns, phase weaknesses, and blunder distributions. Results are stored
directly in the opponent_profiles table.
"""

import json
from typing import Any

import chess
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..services.engine import engine_manager
from ..services.position_selector import select_positions_for_fast

# ─── Phase classification ─────────────────────────────────────────────────────


def classify_phase(ply: int, board: chess.Board) -> str:
    """Heuristic phase: opening < ply 20, endgame when few pieces remain."""
    if ply < 20:
        return "opening"
    piece_count = len(board.piece_map())
    if piece_count <= 12:
        return "endgame"
    return "middlegame"


# ─── Tactical pattern detection ───────────────────────────────────────────────


def describe_tactical_pattern(
    board: chess.Board, played_move: chess.Move, best_move: chess.Move
) -> str | None:
    """Detect common tactical motifs that were missed."""
    board_after_best = board.copy()
    board_after_best.push(best_move)

    # Missed check
    if board_after_best.is_check():
        return "misses checking moves"

    # Missed capture
    if board.is_capture(best_move) and not board.is_capture(played_move):
        captured = board.piece_at(best_move.to_square)
        if captured:
            name = chess.piece_name(captured.piece_type)
            return f"hangs {name}s / misses free captures"

    return None


# ─── Core analysis loop ───────────────────────────────────────────────────────


async def analyze_opponent(
    username: str,
    pgns: list[str],
    player_colors: list[str],
    db: AsyncSession,
) -> dict[str, Any]:
    """
    Analyze up to len(pgns) games for an opponent.
    Returns a stockfish_patterns dict suitable for jsonb storage.
    """

    phase_correct: dict[str, int] = {"opening": 0, "middlegame": 0, "endgame": 0}
    phase_total: dict[str, int] = {"opening": 0, "middlegame": 0, "endgame": 0}

    RANGES = ["1-10", "11-20", "21-30", "31-40", "41+"]
    blunders_by_range: dict[str, int] = {r: 0 for r in RANGES}
    games_with_blunder_in_range: dict[str, set[int]] = {r: set() for r in RANGES}

    pattern_counter: dict[str, int] = {}

    games_analyzed = 0
    all_evals_before: list[int] = []
    all_evals_after: list[int] = []
    blunder_positions: list[
        dict[str, Any]
    ] = []  # for Weakness Drill UI (camelCase keys for frontend)
    MAX_BLUNDER_POSITIONS = 25

    for game_idx, (pgn_text, color_str) in enumerate(zip(pgns, player_colors)):
        if not pgn_text:
            continue

        try:
            candidates = select_positions_for_fast(
                pgn_text, max_positions=settings.fast_max_positions
            )
        except Exception as exc:
            print(f"[opponent_analyzer] PGN parse error game {game_idx}: {exc}")
            continue

        opp_color = chess.WHITE if color_str == "white" else chess.BLACK

        for cand in candidates:
            board: chess.Board = cand.get("board_before") or chess.Board(cand["fen"])
            move_uci: str = cand["move_uci"]
            ply: int = cand["ply"]

            if board.turn != opp_color:
                continue

            try:
                move = chess.Move.from_uci(move_uci)
            except Exception:
                continue

            phase = classify_phase(ply, board)

            info_before = await engine_manager.analyze_position(
                board, mode="fast", timeout=settings.position_timeout_sec
            )
            if info_before is None:
                continue
            score_before = info_before.get("score")
            if score_before is None:
                continue
            # Opponent's POV before their move (they are the side to move here).
            eval_before = score_before.relative.score(mate_score=30000)

            board_after = board.copy()
            board_after.push(move)

            info_after = await engine_manager.analyze_position(
                board_after, mode="fast", timeout=settings.position_timeout_sec
            )
            if info_after is None:
                continue
            score_after = info_after.get("score")
            if score_after is None:
                continue
            # After their move the OTHER side is to move, so negate to keep the
            # opponent's POV. Both evals are now opponent-relative, so a positive
            # swing means their position got worse — regardless of their color.
            eval_after = -score_after.relative.score(mate_score=30000)

            swing = eval_before - eval_after

            all_evals_before.append(eval_before)
            all_evals_after.append(eval_after)

            phase_total[phase] = phase_total.get(phase, 0) + 1
            if swing < 50:
                phase_correct[phase] = phase_correct.get(phase, 0) + 1

            if swing >= 200:
                move_num = (ply // 2) + 1
                if move_num <= 10:
                    range_key = "1-10"
                elif move_num <= 20:
                    range_key = "11-20"
                elif move_num <= 30:
                    range_key = "21-30"
                elif move_num <= 40:
                    range_key = "31-40"
                else:
                    range_key = "41+"

                blunders_by_range[range_key] += 1
                games_with_blunder_in_range[range_key].add(game_idx)

                pv = info_before.get("pv", [])
                best_move_chess = pv[0] if pv else None
                best_move_uci = best_move_chess.uci() if best_move_chess else move_uci
                if best_move_chess:
                    pattern = describe_tactical_pattern(board, move, best_move_chess)
                    if pattern:
                        pattern_counter[pattern] = pattern_counter.get(pattern, 0) + 1
                # Collect position for Weakness Drill (frontend expects camelCase).
                # Include "Punish" mode: position after their blunder + our best reply, so you train
                # finding the refutation (how to take advantage) instead of only what they missed.
                if len(blunder_positions) < MAX_BLUNDER_POSITIONS:
                    entry: dict[str, Any] = {
                        "fen": board.fen(),
                        "playedMoveUci": move_uci,
                        "bestMoveUci": best_move_uci,
                        "swingCp": int(swing),
                        "moveNumber": move_num,
                    }
                    # After their blunder it's our turn; get our best reply for "Punish the blunder" drill.
                    info_reply = await engine_manager.analyze_position(
                        board_after, mode="fast", timeout=settings.position_timeout_sec
                    )
                    if info_reply and info_reply.get("pv"):
                        pv_reply = info_reply["pv"]
                        if pv_reply:
                            best_reply = pv_reply[0]
                            entry["fenAfterBlunder"] = board_after.fen()
                            entry["bestReplyUci"] = best_reply.uci()
                    blunder_positions.append(entry)

        games_analyzed += 1

    def pct(correct: int, total: int) -> float:
        if total == 0:
            return 0.0
        return round((correct / total) * 100, 1)

    phase_accuracy = {
        "opening": pct(phase_correct["opening"], phase_total["opening"]),
        "middlegame": pct(phase_correct["middlegame"], phase_total["middlegame"]),
        "endgame": pct(phase_correct["endgame"], phase_total["endgame"]),
    }

    if all_evals_before:
        good = sum(1 for b, a in zip(all_evals_before, all_evals_after) if (b - a) < 50)
        avg_accuracy = round((good / len(all_evals_before)) * 100, 1)
    else:
        avg_accuracy = 0.0

    blunder_distribution = [
        {
            "range": r,
            "blunderCount": blunders_by_range[r],
            "gamesAffected": len(games_with_blunder_in_range[r]),
        }
        for r in RANGES
    ]

    peak_range = max(RANGES, key=lambda r: blunders_by_range[r])
    if blunders_by_range[peak_range] == 0:
        critical_move_range = "no clear blunder peak"
    else:
        critical_move_range = f"moves {peak_range}"

    top_weaknesses = [
        {"description": desc, "frequency": count}
        for desc, count in sorted(pattern_counter.items(), key=lambda x: -x[1])
    ][:4]

    return {
        "gamesAnalyzed": games_analyzed,
        "phaseAccuracy": phase_accuracy,
        "avgAccuracy": avg_accuracy,
        "blunderDistribution": blunder_distribution,
        "criticalMoveRange": critical_move_range,
        "topWeaknesses": top_weaknesses,
        "blunderPositions": blunder_positions,
    }


# ─── DB persistence ───────────────────────────────────────────────────────────


async def run_opponent_analysis(
    username: str,
    platform: str,
    pgns: list[str],
    player_colors: list[str],
    db: AsyncSession,
) -> None:
    """Background task: run full opponent analysis and write results to DB."""
    await db.execute(
        text("""
            UPDATE opponent_profiles
            SET stockfish_status = 'running', updated_at = NOW()
            WHERE lower(username) = lower(:uname) AND platform = :platform
        """),
        {"uname": username, "platform": platform},
    )
    await db.commit()

    try:
        patterns = await analyze_opponent(username, pgns, player_colors, db)

        await db.execute(
            text("""
                UPDATE opponent_profiles
                SET
                    stockfish_patterns       = cast(:patterns as jsonb),
                    stockfish_status         = 'completed',
                    stockfish_games_analyzed = :games_analyzed,
                    last_stockfish_at        = NOW(),
                    updated_at               = NOW()
                WHERE lower(username) = lower(:uname) AND platform = :platform
            """),
            {
                "patterns": json.dumps(patterns),
                "games_analyzed": patterns["gamesAnalyzed"],
                "uname": username,
                "platform": platform,
            },
        )
        await db.commit()
        print(f"[opponent_analyzer] Completed for {username}: {patterns['gamesAnalyzed']} games")

    except Exception as exc:
        await db.rollback()
        await db.execute(
            text("""
                UPDATE opponent_profiles
                SET stockfish_status = 'failed',
                    stockfish_error  = :err,
                    updated_at       = NOW()
                WHERE lower(username) = lower(:uname) AND platform = :platform
            """),
            {"err": str(exc)[:500], "uname": username, "platform": platform},
        )
        await db.commit()
        print(f"[opponent_analyzer] Failed for {username}: {exc}")
