import os

from sqlalchemy import create_engine, event

from .schema1 import meta as meta

env = os.getenv
production = env("APP_ENV") == "production"
proxy = env("LAB_PROXY_SECRET", "local")
secret = env("LAB_SESSION_SECRET", "development")
url = env("DATABASE_URL", "sqlite:///lab.db")
if production and (
    min(len(proxy), len(secret)) < 32
    or secret == proxy
    or not url.startswith("postgresql+psycopg:")
):
    raise RuntimeError("Configure separate secrets and PostgreSQL")
engine = create_engine(url, pool_pre_ping=True)
if url.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def connect(c, _):
        c.execute("PRAGMA foreign_keys=ON")
        c.isolation_level = None

    @event.listens_for(engine, "begin")
    def begin(c):
        c.exec_driver_sql("BEGIN IMMEDIATE")
