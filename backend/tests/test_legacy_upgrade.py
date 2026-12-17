"""Check legacy tracked schema without opening the source DB for writing."""
import sqlite3
from pathlib import Path

import pytest
from sqlalchemy.ext.asyncio import create_async_engine
from app.core.db_initializer import _init_schema, _run_migrations
from app.models import Base


@pytest.mark.asyncio
async def test_upgrade_legacy_twice(tmp_path):
    source = Path(__file__).resolve().parents[1] / "data/app.db"
    if not source.is_file():
        pytest.skip("No legacy SQLite fixture in this checkout")
    target = tmp_path / "legacy.db"
    def counts(db):
        return [db.execute("select count(*) from "+t).fetchone()[0]
                for t in ("users","tasks","task_details","ai_configs","prompt_configs")]
    with sqlite3.connect(source.as_uri()+"?mode=ro&immutable=1",uri=True) as old, sqlite3.connect(target) as new:
        old.backup(new)
        before = counts(new)
    engine = create_async_engine("sqlite+aiosqlite:///"+str(target))
    try:
        for _ in range(2):
            async with engine.begin() as conn:
                await _init_schema(conn)
                await _run_migrations(conn)
        with sqlite3.connect(target) as db:
            assert counts(db) == before
            assert db.execute("pragma integrity_check").fetchone()[0] == "ok"
            for name,table in Base.metadata.tables.items():
                missing = set(table.columns.keys()) - {r[1] for r in db.execute("pragma table_info("+name+")")}
                assert not missing, (name,missing)
    finally:
        await engine.dispose()
