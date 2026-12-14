from math import exp, log1p
from statistics import median

from .mathlab import SKILLS

grid = [i / 10 for i in range(-40, 41)]


def sigmoid(x):
    return 1 / (1 + exp(-x))


def estimate(rows):
    rows = [
        x
        for x in rows
        if x["status"] == "answered" and not x["assisted"] and x["source"] == "local"
    ]
    logs = [-t * t / 4.5 for t in grid]
    for x in rows:
        b = 0.8 * (x["level"] - 3)
        logs = [
            w - log1p(exp((b - t) * (1 if x["first"] else -1)))
            for w, t in zip(logs, grid)
        ]
    m = max(logs)
    weights = [exp(w - m) for w in logs]
    total = sum(weights)

    def avg(f):
        return sum(f(t) * w for t, w in zip(grid, weights)) / total

    def quantile(p):
        acc = 0
        for t, w in zip(grid, weights):
            acc += w
            if acc >= total * p:
                return round(100 * sigmoid(t))

    pred = [avg(lambda t: sigmoid(t - 0.8 * (level - 3))) for level in range(1, 6)]
    n = len(rows)
    times = [x["elapsed_ms"] for x in rows if x["first"]]
    level = min(range(5), key=lambda i: abs(pred[i] - 0.75)) + 1 if n else 2
    return dict(
        n=n,
        correct=len(times),
        score=round(100 * sigmoid(avg(float))) if n else None,
        interval=[quantile(0.1), quantile(0.9)] if n else None,
        median_ms=median(times) if times else None,
        level=level,
        predicted=round(pred[level - 1] * 100),
        evidence="limited" if n < 5 else "tentative" if n < 15 else "measured",
        model_version="grid1",
    )


def profile(rows):
    return {k: estimate([x for x in rows if x["skill"] == k]) for k in SKILLS}


def weakest(stats):
    eligible = [k for k, x in stats.items() if x["n"] >= 5]
    return min(eligible, key=lambda k: stats[k]["score"], default=None)


def coach(rows, stats):
    result = []
    for skill, x in stats.items():
        if not x["n"]:
            continue
        relevant = [
            r
            for r in rows
            if r["skill"] == skill
            and r["status"] == "answered"
            and not r["assisted"]
            and r["source"] == "local"
        ]
        result.append(
            dict(
                id="training-" + skill,
                skill=skill,
                evidence=x,
                sample_count=x["n"],
                source_session_ids=sorted({r["session_id"] for r in relevant}),
                priority=x["score"],
                action="practice",
                text_key="limited" if x["n"] < 5 else "targeted",
                calibration=[
                    dict(difficulty=level, **estimate(group))
                    for level in range(1, 6)
                    if (group := [r for r in relevant if r["level"] == level])
                ],
            )
        )
    return sorted(result, key=lambda r: r["priority"])
