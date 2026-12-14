from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from .mathlab import Config


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Start(Strict):
    game_id: Literal["diagnostic", "rush", "shift", "nexus", "daily"]
    timed: bool = False
    level: int = Field(2, ge=1, le=5)
    bot: Literal["Beginner", "Balanced", "Expert"] = "Balanced"
    fixture: bool = False


class Action(Strict):
    type: Literal[
        "submit_answer",
        "pass",
        "hint",
        "skip",
        "select_tile",
        "next",
        "pause",
        "resume",
        "abandon",
    ]
    challenge_id: str | None = None
    answer: (
        Annotated[str, Field(max_length=12)]
        | Annotated[list[Annotated[str, Field(max_length=3)]], Field(max_length=39)]
        | None
    ) = None
    tile_id: int | None = Field(None, ge=0, le=24)


class Command(BaseModel):
    client_action_id: UUID
    expected_version: int = Field(ge=0, strict=True)
    action: Action


class Plan(Strict):
    source_session_id: str | None = None
    skill: (
        Literal[
            "addition",
            "subtraction",
            "multiplication",
            "division",
            "pattern",
            "expression",
        ]
        | None
    ) = None
    count: int = Field(8, ge=1, le=12)
    level: int | None = Field(None, ge=1, le=5)
    timed: bool = False
    import_id: str | None = None
    batch_id: str | None = None
    fixture: bool = False


class Preferences(Strict):
    sound: bool = False
    reduced: bool = False
    timed: bool = False


class PublicState(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str
    game_id: str
    mode: str
    status: Literal["active", "completed", "abandoned"]
    version: int
    server_time: float
    phase: Literal["answer", "select", "paused", "feedback", "bot", "ended"]
    provenance: Literal["local", "studio", "fixture"]
    index: int
    total: int
    level: int
    score: int
    deadline: float | None


class Report(PublicState):
    rows: list[dict]
    stats: dict
    answered: int
    correct: int
    suggested: str


class BatchResult(BaseModel):
    model_config = ConfigDict(extra="allow")
    schema_version: str
    id: str
    config: Config
    requested_count: int
    accepted_count: int
    attempted_count: int
    rejected_count: int
    reasons: dict[str, int]
    status: Literal["complete", "partial"]
    items: list[dict]
    elapsed_ms: float
