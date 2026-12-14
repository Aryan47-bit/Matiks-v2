from os import getenv
from threading import BoundedSemaphore

from sqlalchemy import insert, select

from . import schema1 as db
from .mathlab import batch
from .service import get, require

gate = BoundedSemaphore(2)
LIMIT = min(1000, int(getenv("STUDIO_BATCH_LIMIT", "1000")))


def build(g, c):
    require(c.count <= LIMIT, "Batch too large")
    require(gate.acquire(False), "Studio busy", 429)
    try:
        r = batch(c)
    finally:
        gate.release()
    puzzles = r.pop("items")
    key = db.uid()
    g[0].execute(
        insert(db.batches).values(
            id=key, player_id=g[1]["id"], template_id=c.template, report=r
        )
    )
    if puzzles:
        ids = [db.uid() for p in puzzles]
        g[0].execute(
            insert(db.puzzles),
            [
                dict(
                    id=k,
                    player_id=g[1]["id"],
                    template_id=c.template,
                    fingerprint=p["fingerprint"],
                    level=p["level"],
                    data=p,
                )
                for k, p in zip(ids, puzzles)
            ],
        )
        g[0].execute(
            insert(db.items),
            [dict(batch_id=key, puzzle_id=k, item_index=i) for i, k in enumerate(ids)],
        )
    return dict(**r, id=key, items=puzzles[:20])


def read(g, key, offset=0, limit=20):
    b = get(g, db.batches, key)
    rows = g[0].scalars(
        select(db.puzzles.c.data)
        .join(db.items)
        .where(db.items.c.batch_id == key)
        .order_by(db.items.c.item_index)
        .limit(limit)
        .offset(max(0, offset))
    )
    return dict(**b["report"], id=key, items=list(rows))
