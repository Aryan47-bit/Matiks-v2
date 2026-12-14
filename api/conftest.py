"""Keep tests away from configured guest data, including local lab.db."""

import os
import tempfile
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config

work = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = os.getenv("LAB_TEST_DATABASE_URL") or (
    "sqlite:///" + Path(work.name, "test.db").as_posix()
)
os.environ["APP_ENV"] = "test"
os.environ["DEMO_MODE"] = "true"


@pytest.fixture(scope="session", autouse=True)
def migrate():
    command.upgrade(Config("alembic.ini"), "head")
    yield
    from .db import engine

    engine.dispose()
    work.cleanup()
