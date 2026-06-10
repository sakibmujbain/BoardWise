"""
Full game review: analyze every position in the game with Stockfish,
classify each move, and persist per-ply data to analysis_positions.
Also derives turning points and summary so the full recap still works.
"""

import io
import json
import math

import chess
import chess.engine
import chess.pgn
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..services.engine import engine_manager

# ─── Classification ──────────────────────────────────────────────────────────

CLASSIFICATION_THRESHOLDS = [
    (-50, "brilliant"),  # gained ≥50cp beyond expected
    (10, "best"),  # within 10cp of best (same as engine's choice or close)
    (30, "excellent"),
    (100, "good"),
    (200, "inaccuracy"),
    (300, "mistake"),
]


def classify_move(
    eval_before_cp: int, eval_after_cp: int, is_white_turn: bool, is_best: bool
) -> str:
    """
    Classify a move by how much eval was lost (from the moving side's perspective).
    eval_before/after are always from WHITE's absolute perspective (+ = white winning).
    """
    if is_white_turn:
        loss_cp = eval_before_cp - eval_after_cp  # positive = white lost eval
    else:
        loss_cp = eval_after_cp - eval_before_cp  # positive = black lost eval

    if loss_cp <= -50:
        return "brilliant"
    if loss_cp <= 10:
        return "best" if is_best else "excellent"
    if loss_cp <= 30:
        return "good"
    if loss_cp <= 100:
        return "inaccuracy"
    if loss_cp <= 300:
        return "mistake"
    return "blunder"


def score_to_absolute_cp(
    info: chess.engine.InfoDict, board: chess.Board
) -> tuple[int, bool, int | None]:
    """
    Return (eval_cp, is_mate, mate_in) always from WHITE's perspective.
    mate_in > 0 → white mates; mate_in < 0 → black mates.
    """
    score = info.get("score")
    if score is None:
        return 0, False, None

    white_score = score.white()
    if white_score.is_mate():
        mate_in = white_score.mate()
        eval_cp = 30000 if (mate_in is not None and mate_in > 0) else -30000
        return eval_cp, True, mate_in

    cp = white_score.score()
    return (cp if cp is not None else 0), False, None


# ─── Main review pipeline ─────────────────────────────────────────────────────


async def review_game(
    game_id: str,
    pgn: str,
    opening_name: str | None,
    player_color: str,
    db: AsyncSession,
    mode: str = "review",  # "review" or "deep_review"
) -> dict:
    """
    Analyze every position in the game. Returns summary dict compatible with
    AnalyzeResponse. Also saves full position data to analysis_positions.
    """
    # ── Parse PGN ──
    game = chess.pgn.read_game(io.StringIO(pgn))
    if game is None:
        raise ValueError("Invalid or empty PGN")

    board = game.board()
    all_moves = list(game.mainline_moves())

    # Build position list: each entry is the state AFTER the move
    # ply 0 = starting position (no move played yet)
    position_records: list[dict] = []
    position_records.append(
        {
            "ply": 0,
            "fen": board.fen(),
            "move_played": None,
        }
    )
    for move in all_moves:
        move_uci = move.uci()
        board.push(move)
        position_records.append(
            {
                "ply": len(position_records),
                "fen": board.fen(),
                "move_played": move_uci,
            }
        )

    # ── Stockfish analysis ──
    analyzed: list[dict] = []
    for rec in position_records:
        board_pos = chess.Board(rec["fen"])
        info = await engine_manager.analyze_position(
            board_pos,
            mode=mode,
            timeout=settings.position_timeout_sec,
        )

        if info is None:
            analyzed.append(
                {
                    **rec,
                    "eval_cp": 0,
                    "is_mate": False,
                    "mate_in": None,
                    "best_move_uci": None,
                    "best_line_pv": None,
                    "classification": None,
                }
            )
            continue

        eval_cp, is_mate, mate_in = score_to_absolute_cp(info, board_pos)
        pv = info.get("pv", [])
        best_move_uci = pv[0].uci() if pv else None
        best_line_pv = " ".join(m.uci() for m in pv[:6]) if pv else None

        analyzed.append(
            {
                **rec,
                "eval_cp": eval_cp,
                "is_mate": is_mate,
                "mate_in": mate_in,
                "best_move_uci": best_move_uci,
                "best_line_pv": best_line_pv,
                "classification": None,  # filled below
            }
        )

    # ── Classify each move ──
    for i, pos in enumerate(analyzed):
        if i == 0 or pos["move_played"] is None:
            pos["classification"] = None
            continue

        prev = analyzed[i - 1]
        prev_board = chess.Board(prev["fen"])
        is_white_turn = prev_board.turn == chess.WHITE

        # Use capped eval to prevent mate scores from distorting classification
        def cap(v: int) -> int:
            return max(-2000, min(2000, v))

        is_best = pos["move_played"] == prev.get("best_move_uci")
        pos["classification"] = classify_move(
            cap(prev["eval_cp"]),
            cap(pos["eval_cp"]),
            is_white_turn,
            is_best,
        )

    # ── Persist positions ──
    await _save_positions(game_id, analyzed, db)

    # ── Derive turning points from positions ──
    turning_points = _derive_turning_points(analyzed, player_color)

    # ── Compute accuracy ──
    accuracy = _compute_accuracy(analyzed, player_color)

    # ── Generate lessons ──
    lessons = _generate_lessons(turning_points, opening_name)

    # ── Persist summary + turning points ──
    await _save_summary_and_turning_points(
        game_id, turning_points, accuracy, lessons, opening_name, db, mode
    )

    return {
        "positions_analyzed": len(analyzed),
        "turning_points": turning_points,
        "accuracy": accuracy,
        "lessons": lessons,
    }


# ─── Helpers ─────────────────────────────────────────────────────────────────


def _derive_turning_points(analyzed: list[dict], player_color: str) -> list[dict]:
    """Pick the worst moves (blunders/mistakes) for the summary turning points section."""
    candidates = []
    is_player_white = player_color == "white"

    for pos in analyzed:
        if pos["classification"] not in ("blunder", "mistake", "inaccuracy"):
            continue

        i = pos["ply"]
        if i == 0:
            continue

        prev = analyzed[i - 1]
        prev_board = chess.Board(prev["fen"])
        is_white_turn = prev_board.turn == chess.WHITE

        # Only include moves by the player being reviewed
        if is_player_white != is_white_turn:
            continue

        def cap(v: int) -> int:
            return max(-2000, min(2000, v))

        swing = (
            cap(prev["eval_cp"]) - cap(pos["eval_cp"])
            if is_white_turn
            else cap(pos["eval_cp"]) - cap(prev["eval_cp"])
        )

        candidates.append(
            {
                "ply": i,
                "fen": prev["fen"],  # position BEFORE the bad move
                "eval_before_cp": cap(prev["eval_cp"]),
                "eval_after_cp": cap(pos["eval_cp"]),
                "swing_cp": swing,
                "played_move_uci": pos["move_played"],
                "best_move_uci": prev.get("best_move_uci") or pos["move_played"],
                "best_line_pv": prev.get("best_line_pv"),
                "category": pos["classification"],
            }
        )

    # Sort by swing magnitude, keep top 5
    candidates.sort(key=lambda c: abs(c["swing_cp"]), reverse=True)
    return candidates[:5]


def _win_percent_from_cp(cp: int) -> float:
    """
    Convert a centipawn eval (from the moving side's perspective) into a
    win probability 0–100. Uses the Lichess logistic curve. Capping at ±1000cp
    keeps mate scores (stored as ±30000) from saturating the math.
    """
    cp = max(-1000, min(1000, cp))
    return 50 + 50 * (2 / (1 + math.exp(-0.00368208 * cp)) - 1)


def _move_accuracy(win_before: float, win_after: float) -> float:
    """
    Per-move accuracy 0–100 from the drop in win% caused by the move.
    Lichess' published curve: a 0% drop ≈ 100 accuracy, larger drops decay fast.
    """
    win_loss = max(0.0, win_before - win_after)
    acc = 103.1668 * math.exp(-0.04354 * win_loss) - 3.1669
    return max(0.0, min(100.0, acc))


def _compute_accuracy(analyzed: list[dict], player_color: str) -> float:
    """
    Win-percentage based accuracy (Lichess / Chess.com CAPS2 style) — replaces the
    old "% of good moves" heuristic, which gave ~98% for a game with one blunder.

    For each of the player's moves we convert the eval before and after into a win
    probability (from the player's perspective), then score how much win% was lost.
    The game score blends the arithmetic mean with the harmonic mean so that a few
    blunders weigh more heavily, matching how the big sites' numbers "feel".
    """
    is_player_white = player_color == "white"
    move_accuracies: list[float] = []

    for pos in analyzed:
        if pos["ply"] == 0 or pos["move_played"] is None:
            continue
        prev = analyzed[pos["ply"] - 1]
        prev_board = chess.Board(prev["fen"])
        is_white_turn = prev_board.turn == chess.WHITE

        # Only the reviewed player's own moves count toward their accuracy.
        if is_player_white != is_white_turn:
            continue

        # eval_cp is always white-absolute; flip for black so "+" = good for mover.
        sign = 1 if is_white_turn else -1
        win_before = _win_percent_from_cp(sign * prev["eval_cp"])
        win_after = _win_percent_from_cp(sign * pos["eval_cp"])
        move_accuracies.append(_move_accuracy(win_before, win_after))

    if not move_accuracies:
        return 0.0

    mean = sum(move_accuracies) / len(move_accuracies)
    safe = [max(a, 1.0) for a in move_accuracies]  # guard /0 in harmonic mean
    harmonic = len(safe) / sum(1.0 / a for a in safe)
    return round((mean + harmonic) / 2, 1)


def _generate_lessons(turning_points: list[dict], opening_name: str | None) -> list[str]:
    lessons = []
    blunders = [tp for tp in turning_points if tp["category"] == "blunder"]
    mistakes = [tp for tp in turning_points if tp["category"] == "mistake"]

    if blunders:
        worst = max(blunders, key=lambda t: abs(t["swing_cp"]))
        move_num = (worst["ply"] // 2) + 1
        lessons.append(
            f"Move {move_num}: Critical blunder ({worst['played_move_uci']}). "
            f"Best was {worst['best_move_uci']} ({worst['swing_cp']:+d} cp swing)."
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
        early = [tp for tp in turning_points if tp["ply"] <= 20]
        if early:
            lessons.append(f"You deviated from optimal play early in the {opening_name}.")
    return lessons[:5]


async def _save_positions(game_id: str, positions: list[dict], db: AsyncSession) -> None:
    # Clear old data
    await db.execute(
        text("DELETE FROM analysis_positions WHERE game_id = :gid"),
        {"gid": game_id},
    )

    if positions:
        # executemany: one batched call instead of a round-trip per ply
        await db.execute(
            text("""
                INSERT INTO analysis_positions
                  (id, game_id, ply, fen, move_played, eval_cp, is_mate, mate_in,
                   best_move_uci, best_line_pv, classification)
                VALUES
                  (gen_random_uuid(), :gid, :ply, :fen, :mp, :eval, :mate, :mateIn,
                   :bm, :pv, :cls)
            """),
            [
                {
                    "gid": game_id,
                    "ply": pos["ply"],
                    "fen": pos["fen"],
                    "mp": pos["move_played"],
                    "eval": pos["eval_cp"],
                    "mate": pos["is_mate"],
                    "mateIn": pos.get("mate_in"),
                    "bm": pos.get("best_move_uci"),
                    "pv": pos.get("best_line_pv"),
                    "cls": pos.get("classification"),
                }
                for pos in positions
            ],
        )

    await db.commit()


async def _save_summary_and_turning_points(
    game_id: str,
    turning_points: list[dict],
    accuracy: float,
    lessons: list[str],
    opening_name: str | None,
    db: AsyncSession,
    mode: str = "review",  # "review" or "deep_review"
) -> None:
    # Clear old turning points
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
                VALUES
                  (gen_random_uuid(), :gid, :ply, :fen, :ebc, :eac, :scp,
                   :pm, :bm, :pv, :cat)
            """),
            [
                {
                    "gid": game_id,
                    "ply": tp["ply"],
                    "fen": tp["fen"],
                    "ebc": tp["eval_before_cp"],
                    "eac": tp["eval_after_cp"],
                    "scp": tp["swing_cp"],
                    "pm": tp["played_move_uci"],
                    "bm": tp["best_move_uci"],
                    "pv": tp["best_line_pv"],
                    "cat": tp["category"],
                }
                for tp in turning_points
            ],
        )

    await db.execute(
        text("""
            INSERT INTO analysis_summary (game_id, accuracy_like, key_lessons, opening_note, endgame_note)
            VALUES (:gid, :acc, cast(:lessons as jsonb), :on, :en)
            ON CONFLICT (game_id) DO UPDATE
              SET accuracy_like = EXCLUDED.accuracy_like,
                  key_lessons   = EXCLUDED.key_lessons,
                  opening_note  = EXCLUDED.opening_note,
                  endgame_note  = EXCLUDED.endgame_note
        """),
        {
            "gid": game_id,
            "acc": accuracy,
            "lessons": json.dumps(lessons),
            "on": f"Opened with {opening_name}" if opening_name else None,
            "en": None,
        },
    )

    # Mark the matching analysis_jobs row completed. The DB-polling worker stores
    # the requested depth in the `mode` column ('fast' or 'deep'), so we update the
    # row that matches this run's depth.
    job_mode = "deep" if mode == "deep_review" else "fast"
    await db.execute(
        text("""
            INSERT INTO analysis_jobs (id, game_id, mode, status, finished_at)
            VALUES (gen_random_uuid(), :gid, :mode, 'completed', now())
            ON CONFLICT (game_id, mode) DO UPDATE
              SET status = 'completed', finished_at = now()
        """),
        {"gid": game_id, "mode": job_mode},
    )

    await db.commit()
