import tempfile
from pathlib import Path

from sqlalchemy import create_engine, text

from . import db
from .main import limits
from .test_flow import client


def test_normalize_database_url():
    assert (
        db.normalize_database_url("postgres://u:p@host/db?sslmode=require")
        == "postgresql+psycopg://u:p@host/db?sslmode=require"
    )
    assert (
        db.normalize_database_url(
            "postgresql://u:p@host:6543/db?pgbouncer=true&sslmode=require"
        )
        == "postgresql+psycopg://u:p@host:6543/db?sslmode=require"
    )
    assert (
        db.normalize_database_url("postgres+psycopg://u:p@host/db?pgbouncer=true")
        == "postgresql+psycopg://u:p@host/db"
    )
    assert db.normalize_database_url("sqlite:///lab.db") == "sqlite:///lab.db"


def test_ensure_schema_idempotent(monkeypatch):
    with tempfile.TemporaryDirectory() as d:
        iso = create_engine("sqlite:///" + Path(d, "iso.db").as_posix())
        monkeypatch.setattr(db, "engine", iso)
        monkeypatch.setattr(db, "_schema_ready", False)
        try:
            db.ensure_schema(force=True)
            with iso.connect() as c:
                assert (
                    c.scalar(text("SELECT version_num FROM alembic_version")) == "lab1"
                )
                assert c.scalar(text("SELECT count(*) FROM players")) == 0
            db.ensure_schema(force=True)
        finally:
            iso.dispose()


def test_unauthenticated_guest_creation_skips_empty_token_bucket():
    limits.clear()
    try:
        limits["guest" + db.secret] = 999
        c = client()
        assert c.get("me").status_code == 200
    finally:
        limits.clear()


def test_validate_runtime(monkeypatch):
    monkeypatch.setattr(db, "production", True)
    monkeypatch.setattr(db, "proxy", "short")
    monkeypatch.setattr(db, "secret", "s" * 32)
    monkeypatch.setattr(db, "url", "postgresql+psycopg://u:p@host/db")
    try:
        db.validate_runtime()
        assert False, "expected RuntimeError"
    except RuntimeError:
        pass
    monkeypatch.setattr(db, "proxy", "p" * 32)
    db.validate_runtime()
