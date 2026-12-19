from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import auth, circuits, feedback, health, instructor, learning, suggestions, voice
from app.core.config import get_cors_origins
from app.core.monitoring import capture_backend_exception


def create_app() -> FastAPI:
    app = FastAPI(
        title="LUMEN Backend API",
        version="0.1.0",
        description="Deterministic digital logic simulation API for the LUMEN engineering learning platform.",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=get_cors_origins(),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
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
