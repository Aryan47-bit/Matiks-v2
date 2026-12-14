from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB

meta = MetaData()


def uid():
    return str(uuid4())


def now():
    return datetime.now(UTC)


def s(k):
    return Column(k, String, nullable=False)


def i(k):
    return Column(k, Integer, CheckConstraint(k + ">=0"), nullable=False)


def j(k):
    return Column(k, JSON().with_variant(JSONB(), "postgresql"), nullable=False)


def ref(k, t, nullable=False):
    return Column(
        k,
        String,
        ForeignKey(t + ".id", ondelete="CASCADE"),
        index=True,
        nullable=nullable,
    )


def table(name, *cols):
    return Table(
        name,
        meta,
        Column("id", String, primary_key=True, default=uid),
        Column("created_at", DateTime(timezone=True), default=now, nullable=False),
        *cols,
    )


def owner():
    return ref("player_id", "players")


players = table("players", j("preferences"))
guests = table(
    "guest_sessions",
    owner(),
    Column("token_hash", String, unique=True),
    Column("expires_at", DateTime(timezone=True)),
)
sessions = table(
    "game_sessions",
    owner(),
    s("game_id"),
    s("mode"),
    s("provenance"),
    s("status"),
    s("seed"),
    s("rules_version"),
    i("version"),
    j("state"),
    CheckConstraint("status in ('active','completed','abandoned')"),
    Index("by_date", "player_id", "created_at"),
)


def link():
    return ref("session_id", "game_sessions")


events = table(
    "game_events",
    link(),
    i("seq"),
    Column("client_action_id", String),
    s("event_type"),
    s("actor"),
    j("payload"),
    s("schema_version"),
    UniqueConstraint("session_id", "seq"),
    UniqueConstraint("session_id", "client_action_id"),
)
puzzles = table(
    "puzzles",
    owner(),
    s("template_id"),
    s("fingerprint"),
    i("level"),
    j("data"),
    Index("by_level", "template_id", "level"),
)
obs = table(
    "observations",
    owner(),
    link(),
    ref("puzzle_id", "puzzles"),
    i("item_index"),
    s("skill"),
    s("mode"),
    s("source"),
    i("elapsed_ms"),
    j("data"),
    UniqueConstraint("session_id", "item_index"),
    Index("evidence", "player_id", "skill", "created_at"),
)
plans = table(
    "practice_plans",
    owner(),
    ref("source_session_id", "game_sessions", True),
    s("skill"),
    j("config"),
    Column("started", String),
)
batches = table("studio_batches", owner(), s("template_id"), j("report"))
items = table(
    "studio_batch_items",
    ref("batch_id", "studio_batches"),
    ref("puzzle_id", "puzzles"),
    i("item_index"),
    UniqueConstraint("batch_id", "item_index"),
)
imports = table(
    "host_imports",
    owner(),
    s("source"),
    s("external_event_id"),
    j("payload"),
    UniqueConstraint("source", "player_id", "external_event_id"),
)
