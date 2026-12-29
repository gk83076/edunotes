import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import Settings
from app.db.models import Base

logger = logging.getLogger(__name__)


class DatabaseManager:
    """Manages async SQLAlchemy engine for PostgreSQL (with SQLite fallback in dev/tests)."""

    def __init__(self, database_url: str):
        self.database_url = database_url
        self.engine: AsyncEngine = create_async_engine(database_url, echo=False, future=True)
        self.session_factory = async_sessionmaker(
            self.engine, expire_on_commit=False, class_=AsyncSession
        )

    async def init_models(self) -> None:
        try:
            async with self.engine.begin() as conn:
                await conn.execute(text("SELECT 1"))
                await conn.run_sync(Base.metadata.create_all)
                await self._ensure_migration_columns(conn)
        except Exception as exc:
            if not self.database_url.startswith("sqlite"):
                logger.warning(
                    "Primary DB (%s) unreachable (%s); falling back to local SQLite ./edunotes_dev.db",
                    self.database_url,
                    exc,
                )
                await self.engine.dispose()
                self.database_url = "sqlite+aiosqlite:///./edunotes_dev.db"
                self.engine = create_async_engine(self.database_url, echo=False, future=True)
                self.session_factory = async_sessionmaker(
                    self.engine, expire_on_commit=False, class_=AsyncSession
                )
                async with self.engine.begin() as conn:
                    await conn.run_sync(Base.metadata.create_all)
                    await self._ensure_migration_columns(conn)
            else:
                raise

    @staticmethod
    async def _ensure_migration_columns(conn) -> None:
        """Adds new nullable columns safely to existing SQLite/Postgres tables without wiping data."""
        migrations = [
            ("questions", "user_id", "VARCHAR(64)"),
            ("questions", "guest_id", "VARCHAR(64)"),
            ("questions", "attachment_names", "JSON"),
            ("notebooks", "user_id", "VARCHAR(64)"),
            ("notebooks", "guest_id", "VARCHAR(64)"),
            ("notebooks", "final_answer", "VARCHAR(256)"),
        ]
        for table, col, col_type in migrations:
            try:
                await conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {col_type}"))
            except Exception:
                pass

    @asynccontextmanager
    async def session(self) -> AsyncIterator[AsyncSession]:
        async with self.session_factory() as db:
            yield db

    async def close(self) -> None:
        await self.engine.dispose()


def create_db_manager(settings: Settings) -> DatabaseManager:
    return DatabaseManager(settings.database_url)
