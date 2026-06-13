import shutil

from pydantic import field_validator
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

    # Shared secret required on /analyze/* calls (set ANALYSIS_TOKEN on both the
    # worker and this service). Empty = unauthenticated (local dev only).
    token: str = ""

    model_config = {"env_prefix": "ANALYSIS_", "env_file": ".env"}

    @field_validator("database_url", mode="before")
    @classmethod
    def fix_db_url(cls, v: str) -> str:
        # Neon dashboard gives postgresql:// but asyncpg needs postgresql+asyncpg://
        # Also sslmode=require → ssl=require for asyncpg
        if isinstance(v, str):
            if v.startswith("postgres://"):
                v = "postgresql+asyncpg://" + v[len("postgres://") :]
            elif v.startswith("postgresql://"):
                v = "postgresql+asyncpg://" + v[len("postgresql://") :]
            v = v.replace("sslmode=require", "ssl=require")
        return v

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
