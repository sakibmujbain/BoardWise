from enum import StrEnum

from pydantic import BaseModel


class AnalysisMode(StrEnum):
    FAST = "fast"
    DEEP = "deep"


class TurningPoint(BaseModel):
    ply: int
    fen: str
    eval_before_cp: int
    eval_after_cp: int
    swing_cp: int
    played_move_uci: str
    best_move_uci: str
    best_line_pv: str | None = None
    category: str | None = None  # blunder, mistake, inaccuracy, miss


class AnalysisSummary(BaseModel):
    accuracy_like: float | None = None
    key_lessons: list[str] = []
    opening_note: str | None = None
    endgame_note: str | None = None


class AnalyzeRequest(BaseModel):
    mode: AnalysisMode = AnalysisMode.FAST


class AnalyzeResponse(BaseModel):
    game_id: str
    mode: AnalysisMode
    turning_points: list[TurningPoint]
    summary: AnalysisSummary
    positions_analyzed: int
    status: str = "completed"
