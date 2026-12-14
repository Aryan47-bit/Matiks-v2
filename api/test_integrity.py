import time
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import select

from . import schema1 as db
from .db import engine
from .main import limits
from .skills import estimate
from .test_flow import client, cmd


def test_grid():
    row = dict(
        first=True,
        status="answered",
        source="local",
        level=3,
        assisted=False,
        elapsed_ms=12,
    )
    assert estimate([])["score"] is None
    assert (
        estimate([dict(row, level=5)])["score"]
        > estimate([row])["score"]
        > 50
        > estimate([dict(row, first=False)])["score"]
    )
    assert (
        estimate(
            [
                dict(row, assisted=True),
                dict(row, source="fixture"),
                dict(row, status="timeout"),
            ]
        )["n"]
        == 0
    )
    assert estimate([row] * 25)["level"] > estimate([row])["level"]


def test_race():
    c = client()
    s = c.post("sessions", json=dict(game_id="diagnostic")).json()
    url = "sessions/" + s["id"] + "/actions"

    def send(i):
        return c.post(url, json=cmd(s, answer=str(i))).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(send, [1, 2])) == [200, 409]
    with engine.begin() as con:
        assert (
            len(
                list(
                    con.scalars(
                        select(db.obs.c.id).where(db.obs.c.session_id == s["id"])
                    )
                )
            )
            == 1
        )


def test_timer():
    for game in ["nexus", "diagnostic", "rush"]:
        c = client()
        s = c.post("sessions", json=dict(game_id=game, timed=True)).json()
        path = "sessions/" + s["id"]
        with engine.begin() as con:
            t = db.sessions
            state = con.scalar(select(t.c.state).where(t.c.id == s["id"]))
            state["deadline"] = time.time() - 1
            con.execute(t.update().where(t.c.id == s["id"]).values(state=state))
        new = c.get(path).json()
        assert (
            new["index"] == 1
            and new["phase"]
            == {"diagnostic": "ended", "rush": "feedback", "nexus": "bot"}[game]
        )
        assert all(
            x["n"] == 0
            for x in c.get("intelligence/profile?timed=true").json()["stats"].values()
        )


def test_rush():
    c = client()
    s = c.post("sessions", json=dict(game_id="rush")).json()
    path = "sessions/" + s["id"]

    def send(k, **kw):
        return c.post(path + "/actions", json=cmd(s, k, **kw))

    assert send("submit_answer", answer=["n0", "+", "n0"]).status_code == 422
    assert c.get(path).json()["version"] == s["version"]
    q = s["question"]
    incorrect = ["n0", "-", "n1", "-", "n2"]
    if q["tokens"]["n0"] - q["tokens"]["n1"] - q["tokens"]["n2"] == q["target"]:
        incorrect = ["n1", "-", "n0", "-", "n2"]
    s = send("submit_answer", answer=incorrect).json()
    assert s["attempts"] == 1
    s = send("hint").json()
    with engine.begin() as con:
        p = con.scalar(select(db.sessions.c.state).where(db.sessions.c.id == s["id"]))[
            "puzzle"
        ]
    s = send("submit_answer", answer=["(", *p["solution"]["witness"], ")"]).json()
    assert s["feedback"]["correct"] and not s["feedback"]["first"]
    assert c.get("intelligence/profile").json()["stats"]["expression"]["correct"] == 0


def test_rate_limit():
    c = client()
    limits["iplocal"] = 900
    try:
        assert c.get("me").status_code == 429
    finally:
        limits.clear()
