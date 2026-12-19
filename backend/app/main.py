from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import auth, circuits, feedback, health, instructor, learning, suggestions, voice
from app.core.config import get_cors_origins
from app.core.database import db_manager
from app.core.monitoring import capture_backend_exception


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await db_manager.connect()
    try:
        yield
    finally:
        await db_manager.close()


def create_app() -> FastAPI:
    app = FastAPI(
        title="LUMEN Backend API",
        version="0.2.0",
        description="Deterministic digital logic simulation API for the LUMEN engineering learning platform.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=get_cors_origins(),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        # Capture unexpected exceptions when monitoring is configured; never leak stack traces.
        capture_backend_exception(exc, request=request)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected internal error occurred."},
        )

    app.include_router(health.router, prefix="/api")
    app.include_router(auth.router, prefix="/api")
    app.include_router(circuits.router, prefix="/api")
    app.include_router(feedback.router, prefix="/api")
    app.include_router(instructor.router, prefix="/api")
    app.include_router(learning.router, prefix="/api")
    app.include_router(suggestions.router, prefix="/api")
    app.include_router(voice.router, prefix="/api")

    return app


app = create_app()
