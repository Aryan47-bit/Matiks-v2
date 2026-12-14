from datetime import datetime
from pathlib import Path
from typing import Literal, Protocol

from pydantic import BaseModel, Field, model_validator
from sqlalchemy import insert, select

from . import schema1 as db
from .service import require


class Summary(BaseModel):
    answered: int = Field(ge=0, le=500)
    correct: int = Field(ge=0)


class Item(BaseModel):
    item_ref: str
    skill: str
    difficulty_level: int = Field(ge=1, le=5)
    correct: bool
    elapsed_ms: int | None = Field(None, ge=0)
    hints_used: int = Field(0, ge=0)


class Coverage(BaseModel):
    observations_complete: bool


class Duel(BaseModel):
    schema_version: Literal["1.0"]
    event_id: str
    type: Literal["duel.completed"]
    source: Literal["fixture_host"]
    subject_ref: str
    duel_id: str
    game_kind: Literal["math_duel"]
    completed_at: datetime
    summary: Summary
    observations: list[Item] = Field(default_factory=list, max_length=500)
    coverage: Coverage

    @model_validator(mode="after")
    def counts(self):
        n = self.summary.answered
        k = self.summary.correct
        size = len(self.observations)
        hits = sum(i.correct for i in self.observations)
        if not (
            hits <= k <= n
            and size - hits <= n - k
            and len({x.item_ref for x in self.observations}) == size
            and (not self.coverage.observations_complete or n == size)
        ):
            raise ValueError("inconsistent coverage")
        return self


class HostProvider(Protocol):
    def receive(self, g, event: Duel) -> dict: ...


fixture = Duel.model_validate_json(
    (Path(__file__).parents[1] / "packages/contracts/duel.json").read_text()
)


class FixtureHost:
    def receive(self, g, event: Duel):
        require(event == fixture, "Unknown demo event")
        c, p = g
        t = db.imports
        key = c.scalar(
            select(t.c.id).where(
                t.c.player_id == p["id"],
                t.c.source == event.source,
                t.c.external_event_id == event.event_id,
            )
        )
        if key:
            return dict(id=key, duplicate=True)
        key = db.uid()
        c.execute(
            insert(t).values(
                id=key,
                player_id=p["id"],
                source=event.source,
                external_event_id=event.event_id,
                payload=event.model_dump(mode="json"),
            )
        )
        return dict(id=key, duplicate=False)
