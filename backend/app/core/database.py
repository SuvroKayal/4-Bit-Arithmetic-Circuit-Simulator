from typing import Any

from pymongo import ASCENDING, DESCENDING, AsyncMongoClient

from app.core.config import MongoSettings, get_mongo_settings


class DatabaseUnavailableError(Exception):
    """Raised when MongoDB is unconfigured or unreachable."""


class MongoDatabaseManager:
    """Manages AsyncMongoClient lifecycle, health checks, and index initialization."""

    def __init__(self) -> None:
        self._client: AsyncMongoClient | None = None
        self._db: Any = None
        self._uri: str = ""
        self._db_name: str = "lumen"
        self._last_error: str | None = None

    @property
    def is_connected(self) -> bool:
        return self._db is not None

    @property
    def last_error(self) -> str | None:
        return self._last_error

    async def connect(self, settings: MongoSettings | None = None) -> bool:
        cfg = settings or get_mongo_settings()
        if not cfg.uri:
            self._client = None
            self._db = None
            self._last_error = "MONGODB_URI is not configured."
            return False

        try:
            client = AsyncMongoClient(
                cfg.uri,
                serverSelectionTimeoutMS=cfg.timeout_ms,
                connectTimeoutMS=cfg.timeout_ms,
            )
            await client.admin.command("ping")
            db = client[cfg.db_name]
            await ensure_indexes(db)
            self._client = client
            self._db = db
            self._uri = cfg.uri
            self._db_name = cfg.db_name
            self._last_error = None
            return True
        except Exception:
            self._client = None
            self._db = None
            self._last_error = "MongoDB connection failed."
            return False

    async def close(self) -> None:
        if self._client is not None:
            try:
                await self._client.close()
            except Exception:
                pass
        self._client = None
        self._db = None

    async def ping(self) -> dict[str, Any]:
        cfg = get_mongo_settings()
        if not cfg.uri:
            return {"status": "unconfigured", "database": None}
        if self._client is None:
            connected = await self.connect(cfg)
            if not connected:
                return {"status": "unavailable", "database": cfg.db_name}
        try:
            await self._client.admin.command("ping")
            return {"status": "connected", "database": self._db_name}
        except Exception:
            return {"status": "unavailable", "database": self._db_name}

    async def get_db(self) -> Any:
        if self._db is None:
            cfg = get_mongo_settings()
            if not cfg.uri:
                raise DatabaseUnavailableError("MongoDB is not configured.")
            connected = await self.connect(cfg)
            if not connected or self._db is None:
                raise DatabaseUnavailableError("MongoDB is temporarily unavailable.")
        return self._db


async def ensure_indexes(db: Any) -> None:
    """Create unique and query indexes across all LUMEN MongoDB collections."""
    await db["users"].create_index([("google_sub", ASCENDING)], unique=True)
    await db["users"].create_index([("email", ASCENDING)], unique=True)

    await db["learning_sessions"].create_index([("user_id", ASCENDING), ("started_at", DESCENDING)])
    await db["attempts"].create_index([("user_id", ASCENDING), ("concept_key", ASCENDING), ("created_at", DESCENDING)])
    await db["attempts"].create_index([("user_id", ASCENDING), ("circuit_id", ASCENDING), ("created_at", DESCENDING)])
    await db["circuit_runs"].create_index([("user_id", ASCENDING), ("circuit_id", ASCENDING), ("created_at", DESCENDING)])
    await db["saved_circuits"].create_index([("user_id", ASCENDING), ("updated_at", DESCENDING)])
    await db["mistakes"].create_index([("user_id", ASCENDING), ("circuit_id", ASCENDING), ("created_at", DESCENDING)])
    await db["misconceptions"].create_index([("user_id", ASCENDING), ("misconception_code", ASCENDING)], unique=True)
    await db["concept_mastery"].create_index([("user_id", ASCENDING), ("concept_key", ASCENDING)], unique=True)
    await db["lesson_progress"].create_index([("user_id", ASCENDING), ("circuit_id", ASCENDING)], unique=True)
    await db["recommendations"].create_index([("user_id", ASCENDING), ("priority", DESCENDING)])
    await db["feedback_submissions"].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    await db["circuit_suggestions"].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])


db_manager = MongoDatabaseManager()
