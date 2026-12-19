from fastapi import APIRouter

from app.core.database import db_manager

router = APIRouter(tags=["health"])


@router.get("/health")
async def health_check() -> dict:
    db_health = await db_manager.ping()
    return {
        "status": "ok",
        "service": "lumen-backend",
        "database": db_health["status"],
        "databaseName": db_health["database"],
    }
