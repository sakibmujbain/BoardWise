from pydantic import BaseModel
from typing import Optional
from enum import Enum


class AnalysisMode(str, Enum):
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
    best_line_pv: Optional[str] = None
    category: Optional[str] = None  # blunder, mistake, inaccuracy, miss


class AnalysisSummary(BaseModel):
    accuracy_like: Optional[float] = None
    key_lessons: list[str] = []
    opening_note: Optional[str] = None
    endgame_note: Optional[str] = None


class AnalyzeRequest(BaseModel):
    mode: AnalysisMode = AnalysisMode.FAST


class AnalyzeResponse(BaseModel):
    game_id: str
    mode: AnalysisMode
    turning_points: list[TurningPoint]
    summary: AnalysisSummary
    positions_analyzed: int
    status: str = "completed"
