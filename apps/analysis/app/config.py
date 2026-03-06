from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://chess:chess@localhost:5432/chess"
    stockfish_path: str = "/usr/games/stockfish"
    stockfish_threads: int = 1
    stockfish_hash_mb: int = 128
    fast_movetime_ms: int = 200
    fast_depth: int = 13
    deep_movetime_ms: int = 1000
    deep_depth: int = 20
    max_positions_per_game: int = 20
    position_timeout_sec: int = 10
    game_timeout_sec: int = 120

    model_config = {"env_prefix": "ANALYSIS_"}


settings = Settings()
