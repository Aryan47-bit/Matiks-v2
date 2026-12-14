import random
import re

from fastapi import HTTPException
from sqlalchemy import insert, select, update

from . import nexus
from . import schema1 as db
from .db import secret
from .mathlab import SKILLS, Config, display, expr, generate, hashof
from .skills import estimate, profile, weakest


def require(condition, msg="Invalid action", code=422):
    if not condition:
        raise HTTPException(code, msg)


def get(g, table, key):
    row = (
        g[0]
        .execute(
            select(table)
            .where(table.c.id == key, table.c.player_id == g[1]["id"])
            .with_for_update()
        )
        .mappings()
        .first()
    )
    require(row is not None, "Not found", 404)
    return row


def evidence(g, timed=False, skill=None):
    t = db.obs
    q = select(t.c.data).where(
        t.c.player_id == g[1]["id"],
        t.c.mode == ("timed" if timed else "untimed"),
        t.c.source == "local",
    )
    if skill:
        q = q.where(t.c.skill == skill)
    return list(g[0].scalars(q.order_by(t.c.created_at)))


def save_puzzle(g, p):
    return (
        g[0]
        .execute(
            insert(db.puzzles).values(
                player_id=g[1]["id"],
                template_id=p["template_id"],
                level=p["level"],
                fingerprint=p["fingerprint"],
                data=p,
            )
        )
        .inserted_primary_key[0]
    )


def create_plan(g, b):
    src = get(g, db.sessions, b.source_session_id) if b.source_session_id else None
    if src:
        require(src["status"] != "active")
    stats = profile(evidence(g, b.timed)) if not b.fixture else profile([])
    skill = (
        b.skill
        or (weakest(stats) if not src or src["provenance"] == "local" else None)
        or "addition"
    )
    source = src["provenance"] if src else "fixture" if b.fixture else "local"
    if b.import_id:
        get(g, db.imports, b.import_id)
        source = "fixture"
    if b.batch_id:
        get(g, db.batches, b.batch_id)
        p = g[0].scalar(
            select(db.puzzles.c.data)
            .join(db.items)
            .where(db.items.c.batch_id == b.batch_id, db.items.c.item_index == 0)
        )
        require(p)
        source = "studio"
        skill = p["primary_skill"]
    before = stats[skill] if source == "local" else estimate([])
    config = dict(
        count=1 if b.batch_id else b.count,
        level=b.level or before["level"],
        timed=b.timed,
        source=source,
        policy_version="1",
        before=before,
        reason="manual"
        if b.level
        else "nearest 75% predicted success"
        if before["n"]
        else "starter level",
        batch_id=b.batch_id,
        import_id=b.import_id,
    )
    key = db.uid()
    g[0].execute(
        insert(db.plans).values(
            id=key,
            player_id=g[1]["id"],
            source_session_id=b.source_session_id,
            skill=skill,
            config=config,
        )
    )
    return dict(get(g, db.plans, key))


class Game:
    def __init__(self, g, key):
        self.g = g
        self.c, self.user = g
        self.key = key
        self.row = get(g, db.sessions, key)
        self.s = self.row["state"]
        self.now = db.now().timestamp()

    @classmethod
    def start(cls, g, b=None, plan=None):
        key = db.uid()
        seed = db.uid()
        cfg = plan["config"] if plan else b.model_dump()
        game = (
            (
                "rush"
                if plan["skill"] == "expression"
                else "shift"
                if plan["skill"] == "pattern"
                else "drill"
            )
            if plan
            else b.game_id
        )
        source = cfg.get("source", "fixture" if cfg.get("fixture") else "local")
        skills = (
            [plan["skill"]] * cfg["count"]
            if plan
            else SKILLS[:4] * 3
            if game == "diagnostic"
            else ["pattern"] * 10
            if game == "shift"
            else ["expression"] * 5
            if game == "rush"
            else SKILLS[:4] + ["expression", "pattern"]
            if game == "daily"
            else [""] * 12
        )
        if game == "daily":
            seed = hashof([secret, "daily1", str(db.now().date())])
            cfg["level"] = 2
        random.Random(seed).shuffle(skills)
        state = dict(
            skills=skills,
            total=len(skills),
            score=0,
            index=0,
            phase="ready",
            level=cfg["level"],
            timed=cfg["timed"],
            plan=plan["id"] if plan else None,
            deadline=None,
            seq=0,
            feedback=None,
            bot=cfg.get("bot"),
            started=db.now().timestamp(),
            status="active",
        )
        g[0].execute(
            insert(db.sessions).values(
                id=key,
                player_id=g[1]["id"],
                game_id=game,
                mode="timed" if cfg["timed"] else "untimed",
                provenance=source,
                status="active",
                seed=seed,
                rules_version="1",
                version=0,
                state=state,
            )
        )
        obj = cls(g, key)
        obj.event("session.started")
        if plan:
            obj.c.execute(
                update(db.plans).where(db.plans.c.id == plan["id"]).values(started=key)
            )
            obj.event("practice.started")
        if game == "diagnostic" and cfg["timed"]:
            obj.s["deadline"] = obj.now + 90
        if game == "nexus":
            nexus.begin(obj)
        else:
            obj.present()
        obj.save()
        return obj.public()

    @property
    def game(self):
        return self.row["game_id"]

    def event(self, name, payload=None, actor="server", cid=None):
        self.s["seq"] += 1
        self.c.execute(
            insert(db.events).values(
                session_id=self.key,
                seq=self.s["seq"],
                event_type="lab." + name,
                actor=actor,
                payload=payload or {},
                client_action_id=cid,
                schema_version="1.0",
            )
        )

    def save(self):
        self.c.execute(
            update(db.sessions)
            .where(db.sessions.c.id == self.key)
            .values(state=self.s, version=self.s["seq"], status=self.s["status"])
        )

    def present(self):
        s = self.s
        s.update(
            phase="answer",
            attempts=0,
            hints=0,
            begin=self.now,
            feedback=None,
            first=None,
            assisted=False,
            elapsed=None,
            challenge_id=db.uid(),
        )
        skill = s["skills"][s["index"]]
        plan = get(self.g, db.plans, s["plan"]) if s["plan"] else None
        if plan and plan["config"]["batch_id"]:
            puzzle = self.c.scalar(
                select(db.puzzles.c.data)
                .join(db.items)
                .where(
                    db.items.c.batch_id == plan["config"]["batch_id"],
                    db.items.c.item_index == 0,
                )
            )
            s["level"] = puzzle["level"]
        else:
            if plan and s["index"] and plan["config"]["source"] == "local":
                target = estimate(evidence(self.g, s["timed"], skill))["level"]
                s["level"] += max(-1, min(1, target - s["level"]))
            cfg = Config(
                seed=hashof(["play", self.row["seed"]]),
                template="sequence"
                if skill == "pattern"
                else "target_expression"
                if skill == "expression"
                else "arithmetic",
                ops="+-*/"[SKILLS.index(skill)] if skill in SKILLS[:4] else "+-*/",
                level=s["level"],
                signed=skill == "pattern" and s["level"] > 3,
            )
            recent = (
                set(
                    self.c.scalars(
                        select(db.puzzles.c.fingerprint)
                        .where(db.puzzles.c.player_id == self.user["id"])
                        .order_by(db.puzzles.c.created_at.desc())
                        .limit(150)
                    )
                )
                if plan
                else set()
            )
            for retry in range(30):
                try:
                    puzzle = generate(cfg, s["index"], retry)
                except (ValueError, TimeoutError):
                    continue
                if puzzle["fingerprint"] not in recent or retry >= 25:
                    break
            else:
                raise HTTPException(503, "Generation limit")
        s["puzzle"] = puzzle
        s["pid"] = save_puzzle(self.g, puzzle)
        if plan:
            self.c.execute(
                update(db.plans)
                .where(db.plans.c.id == plan["id"])
                .values(
                    config=plan["config"]
                    | dict(puzzle_ids=[*plan["config"].get("puzzle_ids", []), s["pid"]])
                )
            )
        if s["timed"] and self.game not in ("diagnostic", "nexus"):
            s["deadline"] = self.now + 60
        self.event(
            "item.presented", dict(challenge_id=s["challenge_id"], level=s["level"])
        )

    def end(self, status="completed"):
        s = self.s
        s.update(phase="ended", status=status, deadline=None, ended=self.now)
        if s["plan"] and status == "completed":
            plan = get(self.g, db.plans, s["plan"])
            s["before"] = plan["config"]["before"]
            s["after"] = (
                estimate(evidence(self.g, s["timed"], plan["skill"]))
                if self.row["provenance"] == "local"
                else None
            )
            self.event("practice.completed")
        self.event("session." + status, dict(score=s["score"]))

    def record(self, status, correct=False, answer=None):
        s = self.s
        p = s["puzzle"]
        elapsed = (
            s["elapsed"]
            if s["elapsed"] is not None
            else max(0, int((self.now - s["begin"]) * 1000))
        )
        data = dict(
            skill=p["primary_skill"],
            level=s["level"],
            status=status,
            first=s["first"],
            correct=correct,
            hints=s["hints"],
            assisted=s["assisted"],
            attempts=s["attempts"],
            elapsed_ms=elapsed,
            answer=answer,
            prompt=p["public_payload"]["prompt"],
            solution=p["solution"]["worked"],
            source=self.row["provenance"],
            session_id=self.key,
            timed=s["timed"],
            engine_version="1",
            rubric_version="1",
            at=self.now,
            puzzle_id=s["pid"],
        )
        self.c.execute(
            insert(db.obs).values(
                player_id=self.user["id"],
                session_id=self.key,
                puzzle_id=s["pid"],
                item_index=s["index"],
                skill=data["skill"],
                mode=self.row["mode"],
                source=data["source"],
                elapsed_ms=elapsed,
                data=data,
            )
        )
        if self.game == "nexus":
            s["feedback"] = data
            nexus.finish(self, correct)
            return
        s["score"] += int(correct)
        s["index"] += 1
        s["feedback"] = data
        if self.game != "diagnostic":
            s["deadline"] = None
        if s["index"] == s["total"]:
            self.end()
        elif self.game == "diagnostic":
            if status == "timeout":
                self.end()
            else:
                self.present()
        else:
            s["phase"] = "feedback"

    def expire(self):
        s = self.s
        if s["phase"] == "bot" and self.now >= s["bot_at"]:
            nexus.respond(self)
            nexus.turn(self)
            self.save()
            return True
        if s["deadline"] and self.now >= s["deadline"]:
            self.event("turn.timed_out")
            if s["phase"] == "select":
                nexus.finish(self, False, True)
            else:
                self.record("timeout")
            if self.game == "diagnostic" and s["status"] == "active":
                self.end()
            self.save()
            return True
        return False

    def apply(self, cmd):
        s = self.s
        action = cmd.action
        kind = action.type
        cid = str(cmd.client_action_id)
        fingerprint = hashof(cmd.model_dump(mode="json"))
        prev = self.c.scalar(
            select(db.events.c.payload).where(
                db.events.c.session_id == self.key, db.events.c.client_action_id == cid
            )
        )
        if prev:
            require(prev["hash"] == fingerprint, "Command ID conflict", 409)
            return self.public() | dict(duplicate=True)
        if self.expire():
            return self.public() | dict(expired=True)
        require(
            s["status"] == "active" and cmd.expected_version == s["seq"],
            "Session changed. Refresh.",
            409,
        )
        payload = dict(hash=fingerprint, type=kind, tile=action.tile_id)
        self.event("action.accepted", payload, "player", cid)
        if kind == "abandon":
            self.end("abandoned")
        elif self.game == "nexus" and kind == "select_tile":
            require(s["phase"] == "select" and action.tile_id in s["legal"])
            nexus.choose(self, action.tile_id)
        elif self.game == "nexus" and kind == "pass":
            require(s["phase"] in ("select", "answer"))
            if s["phase"] == "answer":
                self.record("skipped")
            else:
                nexus.finish(self, False, True)
        elif kind == "pause" and not s["timed"] and s["phase"] == "answer":
            s.update(phase="paused", paused=self.now)
        elif kind == "resume" and s["phase"] == "paused":
            s.update(phase="answer", begin=s["begin"] + self.now - s["paused"])
        elif kind == "next" and s["phase"] == "feedback":
            self.present()
        else:
            require(s["phase"] == "answer" and s["challenge_id"] == action.challenge_id)
            p = s["puzzle"]
            pub = p["public_payload"]
            sol = p["solution"]
            if kind == "hint" and "tokens" in pub and s["hints"] < 2:
                s["hints"] += 1
                self.event("hint.used", actor="player")
            elif kind == "skip" and self.game != "nexus":
                self.event("item.skipped", actor="player")
                self.record("skipped")
            elif kind == "submit_answer":
                a = action.answer
                if self.game == "rush" or "tokens" in pub:
                    try:
                        value = expr(pub["tokens"], pub["ops"], a)
                    except ValueError as e:
                        raise HTTPException(422, "Invalid expression · " + str(e))
                    a = display(pub["tokens"], a)
                else:
                    require(
                        isinstance(a, str) and re.fullmatch(r"-?[0-9]{1,8}", a),
                        "Enter a whole number",
                    )
                    value = int(a)
                    if "choices" in pub:
                        require(value in pub["choices"])
                ok = value == sol["value"]
                if not s["attempts"]:
                    s.update(
                        first=ok,
                        elapsed=max(0, int((self.now - s["begin"]) * 1000)),
                        assisted=bool(s["hints"]),
                    )
                s["attempts"] += 1
                self.event(
                    "answer.submitted",
                    dict(correct=ok, answer=a, attempt=s["attempts"]),
                    "player",
                )
                if ok or "tokens" not in pub:
                    self.record("answered", ok, a)
                else:
                    s["feedback"] = dict(message=f"That makes {value}. Try again.")
            else:
                raise HTTPException(422, "Invalid action")
        self.save()
        return self.public()

    def public(self):
        s = self.s
        out = {
            k: v
            for k, v in s.items()
            if k
            not in ("puzzle", "skills", "pid", "first", "assisted", "elapsed", "begin")
        }
        out.update(
            id=self.key,
            game_id=self.game,
            mode=self.row["mode"],
            version=s["seq"],
            provenance=self.row["provenance"],
            server_time=self.now,
        )
        if s["phase"] == "answer":
            out["question"] = s["puzzle"]["public_payload"]
            if s["hints"]:
                out["hint"] = s["puzzle"]["solution"]["hints"][s["hints"] - 1]
        return out

    def review(self):
        require(self.s["status"] != "active", "Still playing", 409)
        rows = list(
            self.c.scalars(
                select(db.obs.c.data)
                .where(db.obs.c.session_id == self.key)
                .order_by(db.obs.c.item_index)
            )
        )
        stats = profile(rows)
        answered = [x for x in rows if x["status"] == "answered"]
        suggested = min(
            (k for k in stats if stats[k]["n"]),
            key=lambda k: stats[k]["correct"] / stats[k]["n"],
            default=self.s["skills"][0] or "addition",
        )
        return self.public() | dict(
            rows=rows,
            stats=stats,
            suggested=suggested,
            answered=len(answered),
            correct=sum(x["correct"] for x in answered),
        )
