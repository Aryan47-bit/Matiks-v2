import os
import random

from .mathlab import OPS

DELAY = float(os.getenv("BOT_DELAY", "0.65"))


def board(seed):
    r = random.Random(seed)
    half = [
        dict(owner=0, op=r.choice("+-*/"), level=r.randint(1, 3)) for _ in range(12)
    ]
    cells = (
        half
        + [dict(owner=0, op=r.choice("+-*/"), level=r.randint(2, 3))]
        + [x.copy() for x in reversed(half)]
    )
    for i, owner in [(0, 1), (24, 2)]:
        cells[i].update(owner=owner, level=0)
    return cells


def adjacent(i, j):
    return abs(i % 5 - j % 5) + abs(i // 5 - j // 5) == 1


def moves(b, side):
    return [
        i
        for i, x in enumerate(b)
        if not x["owner"]
        and any(y["owner"] == side and adjacent(i, j) for j, y in enumerate(b))
    ]


def score(b, side):
    own = [x for x in b if x["owner"] == side]
    return sum(x["level"] for x in own), len(own) - 1


def outcome(b):
    a, c = score(b, 1), score(b, 2)
    return (
        "Draw" if a == c else "You win" if a > c else "Bot wins"
    ) + f" · {a[0]} – {c[0]}"


def bot(b, kind, seed):
    r = random.Random(seed)

    def utility(b, i, side):
        new = b.copy()
        new[i] = dict(b[i], owner=side)
        return b[i]["level"] + 0.24 * len(moves(new, side)) + 0.8 * (
            i in moves(b, 3 - side)
        ), new

    def value(i):
        u, new = utility(b, i, 2)
        if kind == "Expert":
            return u - 0.75 * max(
                (utility(new, k, 1)[0] for k in moves(new, 1)), default=0
            )
        return u + r.random() * (7 if kind == "Beginner" else 0.6)

    i = max(moves(b, 2), key=value, default=None)
    if i is None:
        return None, False
    return i, r.random() < {"Beginner": 0.72, "Balanced": 0.91, "Expert": 1.04}[
        kind
    ] - 0.09 * b[i]["level"]


def begin(game):
    s = game.s
    s.update(board=board(game.row["seed"]), opponent=0, side=1, selected=None)
    turn(game)


def turn(game):
    s = game.s
    b = s["board"]
    while True:
        legal = moves(b, 1)
        enemy = moves(b, 2)
        if s["index"] >= 12 or not (legal or enemy):
            s.update(outcome=outcome(b), legal=[])
            game.end()
            return
        s.update(
            phase="select",
            legal=legal,
            side=1,
            selected=None,
            deadline=game.now + 20 if s["timed"] else None,
        )
        if legal:
            return
        game.event("pass", dict(automatic=True), "player")
        finish(game, False, True)
        respond(game)


def choose(game, i):
    s = game.s
    t = s["board"][i]
    s["level"] = t["level"]
    s["skills"][s["index"]] = OPS[t["op"]]
    s["selected"] = i
    game.present()


def finish(game, correct, passed=False):
    s = game.s
    if correct:
        s["board"][s["selected"]]["owner"] = 1
    if passed:
        s["feedback"] = None
    s.update(
        score=score(s["board"], 1)[0],
        phase="bot",
        side=2,
        legal=[],
        deadline=None,
        index=s["index"] + 1,
        bot_at=game.now + DELAY,
    )


def respond(game):
    s = game.s
    b = s["board"]
    i, ok = bot(b, s["bot"], game.row["seed"] + str(s["index"]))
    if ok:
        b[i]["owner"] = 2
    s.update(
        opponent=score(b, 2)[0],
        bot_move="Bot passed"
        if i is None
        else f"Bot {'captured' if ok else 'missed'} tile {i + 1}",
    )
    game.event("bot.turn", dict(tile=i, correct=ok), "bot")
