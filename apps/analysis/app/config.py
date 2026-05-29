import shutil

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://chess:chess@localhost:5432/chess"
    stockfish_path: str = ""
    stockfish_threads: int = 1
    stockfish_hash_mb: int = 128

    # FAST pass: analyze 8-20 critical positions quickly
    fast_movetime_ms: int = 250
    fast_depth: int = 14
    fast_max_positions: int = 18

    # DEEP pass: re-analyze already found turning points at higher depth
    deep_movetime_ms: int = 1000
    deep_depth: int = 20
    deep_max_positions: int = 5
    review_movetime_ms: int = 200
    review_depth: int = 16

    # DEEP REVIEW: all positions at high depth (slow but thorough)
    deep_review_movetime_ms: int = 500
    deep_review_depth: int = 20

    position_timeout_sec: int = 8
    game_timeout_sec: int = 180

    frontend_url: str = "http://localhost:3000"

    model_config = {"env_prefix": "ANALYSIS_", "env_file": ".env"}

    def get_stockfish_path(self) -> str:
        if self.stockfish_path:
            return self.stockfish_path
        # auto-detect
        for candidate in [
            "/usr/games/stockfish",
            "/usr/bin/stockfish",
            "/opt/homebrew/bin/stockfish",
        ]:
            if shutil.which(candidate) or __import__("os").path.isfile(candidate):
                return candidate
        found = shutil.which("stockfish")
        if found:
            return found
        raise RuntimeError("Stockfish binary not found. Set ANALYSIS_STOCKFISH_PATH env var.")


settings = Settings()
