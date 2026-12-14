import hmac
import json
import logging
import os
import secrets
import time
from datetime import timedelta

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import insert, select, text

from . import schema1 as db
from . import studio
from .contracts import (
    BatchResult,
    Command,
    Plan,
    Preferences,
    PublicState,
    Report,
    Start,
)
from .db import engine, ensure_schema, proxy, secret, validate_runtime
from .host import Duel, FixtureHost
from .mathlab import SKILLS, Config
from .schema1 import guests, now, players, uid
from .service import Game, create_plan, evidence, get, require
from .skills import coach, profile, weakest

app = FastAPI(title="Lab", version="1.0")


def digest(value):
    return hmac.digest(secret.encode(), value.encode(), "sha256").hex()


def error(r, n, msg):
    return JSONResponse(dict(code=n, message=msg, request_id=r.state.id), status_code=n)


@app.exception_handler(HTTPException)
async def fail(r, e):
    return error(r, e.status_code, e.detail)


@app.exception_handler(RequestValidationError)
async def invalid(r, e):
    return error(r, 422, "Check input fields")


limits = {}


@app.middleware("http")
async def boundary(r: Request, call_next):
    start = time.monotonic()
    r.state.id = uid()
    if r.url.path.startswith("/v1"):
        try:
            validate_runtime()
        except RuntimeError:
            return error(r, 503, "Lab unavailable. Retry shortly.")
        if not secrets.compare_digest(r.headers.get("x-proxy", ""), proxy):
            return error(r, 403, "Private API")
        if len(await r.body()) > 32768:
            return error(r, 413, "Too large")
        minute = int(start // 60)
        if limits.get("minute") != minute:
            limits.clear()
            limits["minute"] = minute
        buckets = [("ip" + r.headers.get("x-lab-ip", "local"), 900)]
        if token := r.headers.get("x-token", ""):
            buckets.append(("guest" + digest(token), 360))
        for key, cap in buckets:
            limits[key] = limits.get(key, 0) + 1
            if limits[key] > cap:
                return error(r, 429, "Retry next minute")
    try:
        res = await call_next(r)
    except Exception as exc:
        logging.getLogger("uvicorn.error").error(
            json.dumps(dict(id=r.state.id, error=type(exc).__name__))
        )
        return error(r, 503, "Lab unavailable. Retry shortly.")
    res.headers["Cache-Control"] = "private, no-store"
    logging.getLogger("uvicorn.error").info(
        json.dumps(
            dict(
                id=r.state.id,
                path=getattr(r.scope.get("route"), "path", "unknown"),
                status=res.status_code,
                ms=round(1000 * (time.monotonic() - start)),
            )
        )
    )
    return res


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/ready")
def ready():
    try:
        validate_runtime()
        ensure_schema()
        with engine.connect() as c:
            if c.scalar(text("select version_num from alembic_version")) == "lab1":
                return health()
    except Exception:
        pass
    raise HTTPException(503, "Database unavailable")


@app.post("/v1/guests")
def create():
    ensure_schema()
    token = secrets.token_urlsafe(32)
    with engine.begin() as c:
        c.execute(
            players.delete().where(
                players.c.id.in_(
                    select(guests.c.player_id).where(guests.c.expires_at <= now())
                )
            )
        )
        pid = c.execute(insert(players).values(preferences={})).inserted_primary_key[0]
        c.execute(
            insert(guests).values(
                player_id=pid,
                token_hash=digest(token),
                expires_at=now() + timedelta(days=30),
            )
        )
    return dict(token=token)


def guest(r: Request):
    ensure_schema()
    with engine.begin() as c:
        p = (
            c.execute(
                select(players)
                .join(guests)
                .where(
                    guests.c.token_hash == digest(r.headers.get("x-token", "")),
                    guests.c.expires_at > now(),
                )
                .with_for_update()
            )
            .mappings()
            .first()
        )
        if not p:
            raise HTTPException(401, "Guest expired")
        yield c, p


auth = Depends(guest, scope="function")


@app.get("/v1/me")
def me(g=auth):
    return dict(g[1]) | dict(
        capabilities={
            "fixture": os.getenv("DEMO_MODE", "true").lower() == "true",
            "studio_limit": studio.LIMIT,
        }
    )


@app.patch("/v1/me/preferences")
def preferences(body: Preferences, g=auth):
    g[0].execute(
        players.update()
        .where(players.c.id == g[1]["id"])
        .values(preferences=body.model_dump())
    )
    return body


@app.delete("/v1/me")
def delete(g=auth):
    g[0].execute(players.delete().where(players.c.id == g[1]["id"]))
    return health()


@app.get("/v1/sessions")
def history(offset: int = 0, g=auth):
    t = db.sessions
    return list(
        g[0]
        .execute(
            select(
                t.c.id,
                t.c.game_id,
                t.c.mode,
                t.c.provenance,
                t.c.status,
                t.c.created_at,
            )
            .where(t.c.player_id == g[1]["id"])
            .order_by(t.c.created_at.desc())
            .limit(25)
            .offset(max(0, offset))
        )
        .mappings()
    )


@app.get("/v1/me/export")
def export(g=auth):
    t = db.sessions
    return dict(
        player=g[1],
        sessions=[
            dict(
                id=r.id,
                game_id=r.game_id,
                mode=r.mode,
                provenance=r.provenance,
                status=r.status,
                created_at=r.created_at,
            )
            for r in g[0].execute(select(t).where(t.c.player_id == g[1]["id"]))
        ],
        observations=list(
            g[0].scalars(select(db.obs.c.data).where(db.obs.c.player_id == g[1]["id"]))
        ),
    )


@app.post("/v1/sessions", response_model=PublicState)
def start(body: Start, g=auth):
    return Game.start(g, body)


@app.get("/v1/sessions/{key}", response_model=PublicState)
def session(key: str, g=auth):
    obj = Game(g, key)
    obj.expire()
    return obj.public()


@app.post("/v1/sessions/{key}/actions", response_model=PublicState)
def action(key: str, body: Command, g=auth):
    return Game(g, key).apply(body)


@app.post("/v1/sessions/{key}/abandon", response_model=PublicState)
def abandon(key: str, body: Command, g=auth):
    require(body.action.type == "abandon")
    return Game(g, key).apply(body)


@app.get("/v1/sessions/{key}/review", response_model=Report)
def review(key: str, g=auth):
    return Game(g, key).review()


@app.get("/v1/sessions/{key}/replay")
def replay(key: str, g=auth):
    obj = Game(g, key)
    require(obj.s["status"] != "active")
    t = db.events
    return list(
        g[0]
        .execute(select(t).where(t.c.session_id == key).order_by(t.c.seq))
        .mappings()
    )


@app.post("/v1/practice/plans")
def plan(body: Plan, g=auth):
    return create_plan(g, body)


@app.get("/v1/practice/plans/{key}")
def read_plan(key: str, g=auth):
    return dict(get(g, db.plans, key))


@app.post("/v1/practice/plans/{key}/start", response_model=PublicState)
def train(key: str, g=auth):
    p = get(g, db.plans, key)
    return Game(g, p["started"]).public() if p["started"] else Game.start(g, plan=p)


@app.get("/v1/intelligence/profile")
def intelligence(timed: bool = False, level: int = 0, g=auth):
    rows = [x for x in evidence(g, timed) if not level or x["level"] == level]
    stats = profile(rows)
    return dict(
        stats=stats,
        suggested=weakest(stats),
        insights=coach(rows, stats),
        timeouts=sum(x["status"] == "timeout" for x in rows),
    )


@app.get("/v1/intelligence/history")
def progression(timed: bool = False, level: int = 0, offset: int = 0, g=auth):
    return [x for x in evidence(g, timed) if not level or x["level"] == level][::-1][
        offset : offset + 150
    ]


@app.get("/v1/games")
def catalog(g=auth):
    return [
        dict(
            game_id=k,
            version="1",
            title=name,
            skills=tags,
            modes=["timed", "untimed"],
            config=Start.model_json_schema(),
        )
        for k, name, tags in [
            ("nexus", "Number Nexus", SKILLS[:4]),
            ("rush", "Equation Rush", ["expression"]),
            ("shift", "Sequence Shift", ["pattern"]),
            ("diagnostic", "Quick diagnostic", SKILLS[:4]),
            ("daily", "Daily mix", SKILLS),
        ]
    ]


@app.get("/v1/studio/templates")
def templates(g=auth):
    return dict(config=Config.model_json_schema(), limit=studio.LIMIT)


@app.post("/v1/studio/preview", response_model=BatchResult)
def preview(body: Config, g=auth):
    return studio.build(g, body.model_copy(update={"count": 1}))


@app.post("/v1/studio/batches", response_model=BatchResult)
def generate_batch(body: Config, g=auth):
    return studio.build(g, body)


@app.get("/v1/studio/batches/{key}", response_model=BatchResult)
def read_batch(key: str, offset: int = 0, g=auth):
    return studio.read(g, key, offset)


@app.get("/v1/studio/batches/{key}/export", response_model=BatchResult)
def download_batch(key: str, g=auth):
    return studio.read(g, key, limit=1000)


@app.get("/v1/sessions/{key}/puzzles/{pid}")
def inspect_puzzle(key: str, pid: str, g=auth):
    obj = Game(g, key)
    require(
        obj.s["status"] != "active"
        and g[0].scalar(
            select(db.obs.c.id).where(
                db.obs.c.session_id == key, db.obs.c.puzzle_id == pid
            )
        ),
        "Not found",
        404,
    )
    return get(g, db.puzzles, pid)["data"]


@app.post("/v1/host/fixture/events")
def receive(event: Duel, g=auth):
    require(os.getenv("DEMO_MODE", "true").lower() == "true", "Demo disabled", 404)
    return FixtureHost().receive(g, event)
