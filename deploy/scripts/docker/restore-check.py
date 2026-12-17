"""Restore a TestPilot backup in a fresh private directory, without touching live volumes."""
import argparse
import sqlite3
import tarfile
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("archive", type=Path)
parser.add_argument("destination", type=Path)
args = parser.parse_args()
target = args.destination.resolve()
target.mkdir(mode=0o700, exist_ok=False)
with tarfile.open(args.archive, "r:gz") as archive:
    for member in archive:
        path = Path(member.name)
        if (not path.parts or path.parts[0] not in ("data", "uploads")
                or ".." in path.parts or not (member.isdir() or member.isfile())):
            raise ValueError("Unexpected archive entry")
        archive.extract(member, target, filter="data")
if not (target / "uploads").is_dir():
    raise ValueError("Missing uploads directory")
uri = (target / "data" / "app.db").as_uri() + "?mode=ro"
with sqlite3.connect(uri, uri=True) as db:
    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise ValueError("Database integrity check failed")
    if db.execute("PRAGMA foreign_key_check").fetchone():
        raise ValueError("Broken foreign keys")
    for table in ("users", "projects", "requirements", "test_cases", "defects"):
        print(table, db.execute(f"SELECT count(*) FROM {table}").fetchone()[0])
    if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='project_events'").fetchone():
        invalid = db.execute("""SELECT count(*) FROM project_events WHERE kind='附件'
            AND (attachment IS NULL OR length(attachment) IS NOT json_extract(detail,'$.size'))""").fetchone()[0]
        if invalid:
            raise ValueError("Invalid requirement attachment length")
        print("attachments", db.execute("SELECT count(*) FROM project_events WHERE kind='附件'").fetchone()[0])
print("Restored copy verified:", target)
