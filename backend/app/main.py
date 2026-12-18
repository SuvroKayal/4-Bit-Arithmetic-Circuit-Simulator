from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import circuits, feedback, health, instructor


def create_app() -> FastAPI:
    app = FastAPI(
        title="LUMEN Backend API",
        version="0.1.0",
        description="Deterministic digital logic simulation API for the LUMEN engineering learning platform.",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ],
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
        # Never leak stack traces or internal details to clients.
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected internal error occurred."},
        )

    app.include_router(health.router, prefix="/api")
    app.include_router(circuits.router, prefix="/api")
    app.include_router(feedback.router, prefix="/api")
    app.include_router(instructor.router, prefix="/api")

    return app


app = create_app()
