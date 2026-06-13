import time
import traceback
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .routers.analysis import router as analysis_router
from .routers.opponent import router as opponent_router
from .services.engine import engine_manager

_start_time = time.time()


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("[boardwise-analysis] Starting up — warming Stockfish engine...")
    try:
        await engine_manager.get_engine()
        print("[boardwise-analysis] Engine ready.")
    except Exception as e:
        print(f"[boardwise-analysis] WARNING: Engine failed to start: {e}")
    yield
    print("[boardwise-analysis] Shutting down engine...")
    await engine_manager.close()


app = FastAPI(
    title="BoardWise Analysis Service",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


async def require_token(authorization: str | None = Header(default=None)):
    """Reject /analyze/* calls without the shared secret. If ANALYSIS_TOKEN is
    unset (local dev), auth is skipped. /health stays open for HF healthchecks."""
    expected = settings.token
    if not expected:
        return
    if authorization != f"Bearer {expected}":
        raise HTTPException(status_code=401, detail="Unauthorized")


app.include_router(analysis_router, dependencies=[Depends(require_token)])
app.include_router(opponent_router, dependencies=[Depends(require_token)])


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    tb = traceback.format_exc()
    print(f"[boardwise-analysis] Unhandled exception on {request.method} {request.url.path}:\n{tb}")
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc), "traceback": tb[-1000:]},
    )


@app.get("/health")
async def health():
    engine_ok = engine_manager._engine is not None
    uptime_s = int(time.time() - _start_time)
    return {
        "status": "ok",
        "service": "boardwise-analysis",
        "version": "0.1.0",
        "uptime_seconds": uptime_s,
        "stockfish": "ready" if engine_ok else "not_started",
        "stockfish_path": settings.stockfish_path or "auto",
        "review_depth": settings.review_depth,
        "deep_review_depth": settings.deep_review_depth,
    }
