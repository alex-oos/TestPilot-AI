from contextlib import asynccontextmanager
from pathlib import Path

from sqlalchemy import event, text
import json
from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings

_DB_PATH = Path(settings.SQLITE_DB_PATH)
_DB_PATH.parent.mkdir(parents=True, exist_ok=True)

DATABASE_URL = f"sqlite+aiosqlite:///{_DB_PATH}"

async_engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    echo_pool=False,
    pool_pre_ping=True,
    pool_recycle=3600,
    pool_size=5,
    max_overflow=10,
)


@event.listens_for(async_engine.sync_engine, "connect")
def _set_sqlite_pragma(dbapi_conn, connection_record):
    """Per-connection SQLite tuning for WAL mode, concurrency, and performance."""
    cursor = dbapi_conn.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA synchronous=NORMAL")
    cursor.execute("PRAGMA busy_timeout=5000")
    cursor.execute("PRAGMA cache_size=-8000")  # 8MB
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA temp_store=MEMORY")
    cursor.close()


AsyncSessionLocal = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


@asynccontextmanager
async def transactional_session():
    async with AsyncSessionLocal() as db:
        async with db.begin():
            yield db


async def get_db(request: Request):
    async with AsyncSessionLocal() as db:
        if request.method in {"POST", "PUT", "PATCH", "DELETE"} and hasattr(request.state, "identity"):
            from sqlalchemy import text
            from app.util.time_utils import now_str

            @event.listens_for(db.sync_session, "before_commit", once=True)
            def record_write(session):
                # Record only the route and resource identifiers, never form data or credentials.
                session.execute(text("""INSERT INTO project_events
                    (project_id,actor,kind,subject,detail,created_at)
                    VALUES (:pid,:actor,:kind,:subject,:detail,:ts)"""), dict(
                    pid=request.state.project_id, actor=request.state.identity["user"],
                    kind=request.method, subject=request.scope["route"].path,
                    detail=json.dumps(request.path_params), ts=now_str()))
        yield db
