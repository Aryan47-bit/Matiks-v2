import os
import threading
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy import create_engine, event, text

from .schema1 import meta as meta


def normalize_database_url(raw: str) -> str:
    """Normalize PostgreSQL URLs for psycopg3 and strip unsupported pooler params."""
    value = raw.strip()
    for prefix in ("postgres://", "postgresql://", "postgres+psycopg://"):
        if value.startswith(prefix):
            value = "postgresql+psycopg://" + value.split("://", 1)[1]
            break
    if not value.startswith("postgresql+psycopg:") or "?" not in value:
        return value
    parts = urlsplit(value)
    query = [
        (k, v)
        for k, v in parse_qsl(parts.query, keep_blank_values=True)
        if k != "pgbouncer"
    ]
    return urlunsplit(
        (parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment)
    )


env = os.getenv
hosted = env("VERCEL_ENV") in {"preview", "production"}
production = env("APP_ENV") == "production" or hosted
proxy = env("LAB_PROXY_SECRET", "local")
secret = env("LAB_SESSION_SECRET", "development")
url = normalize_database_url(
    env("DATABASE_URL") or env("POSTGRES_URL") or "sqlite:///lab.db"
)


def validate_runtime() -> None:
    """Verify production secrets and PostgreSQL configuration."""
    if production and (
        min(len(proxy), len(secret)) < 32
        or secret == proxy
        or not url.startswith("postgresql+psycopg:")
    ):
        raise RuntimeError("Configure separate secrets and PostgreSQL")


pool = (
    {
        "pool_size": 2,
        "max_overflow": 2,
        "pool_timeout": 8,
        "pool_recycle": 300,
        "connect_args": {"prepare_threshold": None, "connect_timeout": 8},
    }
    if hosted and url.startswith("postgresql+psycopg:")
    else {}
)
engine = create_engine(url, pool_pre_ping=True, **pool)
if url.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def connect(c, _):
        c.execute("PRAGMA foreign_keys=ON")
        c.isolation_level = None

    @event.listens_for(engine, "begin")
    def begin(c):
        c.exec_driver_sql("BEGIN IMMEDIATE")


_schema_ready = False
_schema_lock = threading.Lock()


def ensure_schema(force: bool = False) -> None:
    """Bootstrap schema on hosted cold starts if Alembic has not run yet."""
    global _schema_ready
    if _schema_ready:
        return
    if not force:
        validate_runtime()
        if not (
            url.startswith("postgresql+psycopg:")
            and (hosted or env("AUTO_MIGRATE", "").lower() == "true")
        ):
            return
    with _schema_lock:
        if _schema_ready:
            return
        with engine.begin() as c:
            if c.dialect.name == "postgresql":
                has_version = c.scalar(
                    text("SELECT to_regclass('public.alembic_version')")
                )
                if (
                    has_version
                    and c.scalar(text("SELECT version_num FROM alembic_version"))
                    == "lab1"
                ):
                    _schema_ready = True
                    return
                c.execute(text("SELECT pg_advisory_xact_lock(7261091)"))
                has_version = c.scalar(
                    text("SELECT to_regclass('public.alembic_version')")
                )
                ver = (
                    c.scalar(text("SELECT version_num FROM alembic_version"))
                    if has_version
                    else None
                )
                if ver != "lab1":
                    meta.create_all(c, checkfirst=True)
                    c.execute(
                        text(
                            "CREATE TABLE IF NOT EXISTS alembic_version "
                            "(version_num VARCHAR(32) NOT NULL PRIMARY KEY)"
                        )
                    )
                    c.execute(
                        text(
                            "INSERT INTO alembic_version (version_num) "
                            "VALUES ('lab1') ON CONFLICT DO NOTHING"
                        )
                    )
            else:
                meta.create_all(c, checkfirst=True)
                c.execute(
                    text(
                        "CREATE TABLE IF NOT EXISTS alembic_version "
                        "(version_num VARCHAR(32) NOT NULL PRIMARY KEY)"
                    )
                )
                c.execute(
                    text(
                        "INSERT OR IGNORE INTO alembic_version (version_num) "
                        "VALUES ('lab1')"
                    )
                )
        _schema_ready = True
