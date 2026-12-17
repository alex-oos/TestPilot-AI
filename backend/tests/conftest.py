"""Isolate tests from local users, uploads, caches, and the vector index."""
import asyncio
import os
import secrets
from tempfile import TemporaryDirectory

_store = TemporaryDirectory(prefix="testpilot-")
os.environ.update(
    SQLITE_DB_PATH=_store.name + "/test.db",
    QDRANT_PATH=_store.name + "/vectors",
    QDRANT_URL="",
    TESTPILOT_EDITOR_DIR=_store.name + "/editor",
    TESTPILOT_UPLOAD_DIR=_store.name + "/uploads",
    JWT_SECRET_KEY=secrets.token_hex(32),
    TESTPILOT_ADMIN_PASSWORD=secrets.token_urlsafe(24),
    COOKIE_SECURE="false",
    LITELLM_LOCAL_MODEL_COST_MAP="True",
)
from app.core.database import async_engine
from app.core.db_initializer import init_db


async def setup():
    await init_db()
    await async_engine.dispose()


def pytest_sessionstart(session):
    asyncio.run(setup())


def pytest_sessionfinish(session, exitstatus):
    asyncio.run(async_engine.dispose())
