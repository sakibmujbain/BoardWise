import asyncio

import chess
import chess.engine

from ..config import settings


class EngineManager:
    """Manages a single Stockfish UCI process with timeout and crash recovery."""

    def __init__(self):
        self._engine: chess.engine.SimpleEngine | None = None
        self._lock = asyncio.Lock()

    def _spawn(self) -> chess.engine.SimpleEngine:
        path = settings.get_stockfish_path()
        engine = chess.engine.SimpleEngine.popen_uci(path)
        engine.configure(
            {
                "Threads": settings.stockfish_threads,
                "Hash": settings.stockfish_hash_mb,
            }
        )
        return engine

    async def get_engine(self) -> chess.engine.SimpleEngine:
        if self._engine is None:
            self._engine = await asyncio.get_event_loop().run_in_executor(None, self._spawn)
        return self._engine

    async def analyze_position(
        self,
        board: chess.Board,
        mode: str = "fast",
        timeout: int = 8,
    ) -> chess.engine.InfoDict | None:
        """Analyze a single position. Returns engine info or None on failure."""
        if mode == "fast":
            limit = chess.engine.Limit(
                time=settings.fast_movetime_ms / 1000,
                depth=settings.fast_depth,
            )
        elif mode == "review":
            limit = chess.engine.Limit(
                time=settings.review_movetime_ms / 1000,
                depth=settings.review_depth,
            )
        elif mode == "deep_review":
            limit = chess.engine.Limit(
                time=settings.deep_review_movetime_ms / 1000,
                depth=settings.deep_review_depth,
            )
        else:
            limit = chess.engine.Limit(
                time=settings.deep_movetime_ms / 1000,
                depth=settings.deep_depth,
            )

        async with self._lock:
            for attempt in range(2):
                try:
                    engine = await self.get_engine()
                    result = await asyncio.wait_for(
                        asyncio.get_event_loop().run_in_executor(
                            None,
                            lambda: engine.analyse(board, limit),
                        ),
                        timeout=timeout,
                    )
                    # engine.analyse without multipv returns a single InfoDict
                    return result
                except (TimeoutError, chess.engine.EngineTerminatedError) as e:
                    print(
                        f"[engine] Attempt {attempt + 1} failed ({type(e).__name__}), restarting..."
                    )
                    await self._restart()
                except Exception as e:
                    print(f"[engine] Unexpected error: {e}")
                    await self._restart()
            return None

    async def _restart(self):
        try:
            if self._engine:
                await asyncio.get_event_loop().run_in_executor(None, self._engine.quit)
        except Exception:
            pass
        self._engine = None
        try:
            self._engine = await asyncio.get_event_loop().run_in_executor(None, self._spawn)
        except Exception as e:
            print(f"[engine] Failed to restart: {e}")

    async def close(self):
        if self._engine:
            try:
                await asyncio.get_event_loop().run_in_executor(None, self._engine.quit)
            except Exception:
                pass
            self._engine = None


def score_to_cp(score: chess.engine.Score, board_turn: chess.Color) -> int:
    """Convert engine score to centipawns from the perspective of the player to move."""
    if score.is_mate():
        mate_in = score.mate()
        if mate_in is None:
            return 0
        # Positive = player wins, negative = player loses
        return 30000 if mate_in > 0 else -30000
    cp = score.score()
    if cp is None:
        return 0
    # score() is always from white's POV in python-chess
    return cp if board_turn == chess.WHITE else -cp


# Global singleton
engine_manager = EngineManager()
