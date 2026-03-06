import io

import chess
import chess.pgn


def is_critical_position(board: chess.Board, move: chess.Move) -> bool:
    """Return True if this move/position warrants engine evaluation."""
    # Always evaluate: checks, captures, promotions
    if board.is_check():
        return True
    if board.is_capture(move):
        return True
    if move.promotion is not None:
        return True
    return False


def select_positions_for_fast(
    pgn_text: str,
    max_positions: int = 18,
    sample_every: int = 6,
) -> list[dict]:
    """
    Parse PGN and select candidate positions for FAST engine analysis.
    Returns list of dicts: {ply, fen, move_uci, board_copy}
    """
    try:
        game = chess.pgn.read_game(io.StringIO(pgn_text))
    except Exception as e:
        raise ValueError(f"Failed to parse PGN: {e}")

    if game is None:
        raise ValueError("Empty PGN")

    candidates: list[dict] = []
    board = game.board()
    ply = 0

    for node in game.mainline():
        move = node.move
        if move is None:
            break

        ply += 1

        # Skip opening book moves (first 4 plies = first 2 full moves each side)
        if ply <= 4:
            board.push(move)
            continue

        include = False

        # Always include critical positions
        if is_critical_position(board, move):
            include = True

        # Sample every N plies to catch quiet blunders
        if ply % sample_every == 0:
            include = True

        if include:
            candidates.append(
                {
                    "ply": ply,
                    "fen": board.fen(),
                    "move_uci": move.uci(),
                    "board_before": board.copy(),
                }
            )

        board.push(move)

    # Cap to max_positions, evenly spaced if needed
    if len(candidates) > max_positions:
        step = len(candidates) / max_positions
        candidates = [candidates[round(i * step)] for i in range(max_positions)]

    return candidates


def select_positions_for_deep(
    turning_points: list[dict],
    max_positions: int = 5,
) -> list[dict]:
    """Select top N already-identified turning points for deep re-analysis."""
    sorted_tp = sorted(turning_points, key=lambda x: abs(x.get("swing_cp", 0)), reverse=True)
    return sorted_tp[:max_positions]
