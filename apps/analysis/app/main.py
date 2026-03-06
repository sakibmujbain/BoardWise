from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routers.analysis import router as analysis_router
from .services.engine import engine_manager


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
    allow_origins=["http://localhost:3000"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(analysis_router)


@app.get("/health")
async def health():
    engine_ok = engine_manager._engine is not None
    return {
        "status": "ok",
        "service": "boardwise-analysis",
        "engine": "ready" if engine_ok else "not started",
    }
