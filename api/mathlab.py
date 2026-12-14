import hashlib
import json
import operator
import random
import time
from fractions import Fraction
from statistics import median
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

OPS = dict(zip("+-*/", ["addition", "subtraction", "multiplication", "division"]))
SKILLS = [*OPS.values(), "expression", "pattern"]
CALC = {"+": operator.add, "-": operator.sub, "*": operator.mul, "/": operator.truediv}
FAMILIES = ["arithmetic", "geometric", "quadratic", "alternating"]


class Config(BaseModel):
    model_config = ConfigDict(extra="forbid")
    template: Literal["arithmetic", "target_expression", "sequence"] = "arithmetic"
    seed: str = Field(min_length=1, max_length=80)
    level: int = Field(2, ge=1, le=5)
    count: int = Field(1, ge=1, le=1000)
    ops: str = Field("+-*/", pattern=r"^[+*/-]{1,4}$")
    signed: bool = False
    low: int = Field(1, ge=0, le=99)
    high: int | None = Field(None, ge=2, le=999)
    tokens: int | None = Field(None, ge=3, le=5)
    family: Literal["mixed", "arithmetic", "geometric", "quadratic", "alternating"] = (
        "mixed"
    )

    @model_validator(mode="after")
    def bounds(self):
        if (
            self.high is not None
            and self.low > self.high
            or len(set(self.ops)) != len(self.ops)
        ):
            raise ValueError("bounds")
        if self.template == "target_expression" and (
            self.low > 20 or (self.high or 1) > 20
        ):
            raise ValueError("token bounds")
        return self


def hashof(o):
    return hashlib.sha256(json.dumps(o, sort_keys=True).encode()).hexdigest()


def expr(tokens, ops, stream):
    if not isinstance(stream, list) or not 1 <= len(stream) <= 39:
        raise ValueError("length")
    used = set()
    pos = 0

    def parse(minimum=0, depth=0):
        nonlocal pos
        if depth > 10 or pos >= len(stream):
            raise ValueError("incomplete")
        x = stream[pos]
        pos += 1
        if x == "(":
            value = parse(0, depth + 1)
            if stream[pos : pos + 1] != [")"]:
                raise ValueError("parenthesis")
            pos += 1
        elif x in tokens and x not in used:
            used.add(x)
            value = Fraction(tokens[x])
        else:
            raise ValueError("token")
        while pos < len(stream) and stream[pos] in CALC:
            op = stream[pos]
            prec = 1 + (op in "*/")
            if prec < minimum:
                break
            if op not in ops:
                raise ValueError("operator")
            pos += 1
            right = parse(prec + 1, depth + 1)
            if op == "/" and not right:
                raise ValueError("division by zero")
            value = CALC[op](value, right)
        return value

    v = parse()
    if pos != len(stream) or len(used) != len(tokens):
        raise ValueError("use each number once")
    return v


def solve(tokens, ops):
    dp = {
        1 << k: {Fraction(v): ([key], False)}
        for k, (key, v) in enumerate(tokens.items())
    }
    end = (1 << len(tokens)) - 1
    visits = 0
    bounded = False
    start = time.monotonic()
    for mask in range(1, end + 1):
        if mask in dp:
            continue
        out = dp[mask] = {}
        a = (mask - 1) & mask
        while a:
            b = mask ^ a
            if a < b:
                for x, (left, fl) in dp[a].items():
                    for y, (right, fr) in dp[b].items():
                        visits += 1
                        if visits > 45000 or (
                            visits % 256 == 0 and time.monotonic() - start > 0.55
                        ):
                            raise TimeoutError()
                        for op in ops:
                            pairs = [(x, y, left, right)]
                            if op in "-/":
                                pairs.append((y, x, right, left))
                            elif tuple(left) > tuple(right):
                                pairs = [(y, x, right, left)]
                            for p, q, lhs, rhs in pairs:
                                if op == "/" and not q:
                                    continue
                                val = CALC[op](p, q)
                                if abs(val) > 4000000 or val.denominator > 200000:
                                    bounded = True
                                    continue
                                if val not in out:
                                    out[val] = (
                                        ["(", *lhs, op, *rhs, ")"],
                                        fl or fr or val.denominator != 1,
                                    )
            a = (a - 1) & mask
    return dp[end], dict(
        states=sum(map(len, dp.values())),
        pairs=visits,
        completeness="bounded" if bounded else "exhaustive values",
        solution_count_lower_bound=1,
        min_ops=len(tokens) - 1,
    )


def display(tokens, w):
    return " ".join(str(tokens.get(k, k)) for k in w)


def expression(c, r):
    n = c.tokens or (3 if c.level < 3 else 4)
    hi = c.high or [9, 9, 12, 16, 20][c.level - 1]
    ops = c.ops.replace("/", "") if c.level < 3 and c.ops != "/" else c.ops
    t = {f"n{i}": r.randint(max(1, c.low), hi) for i in range(n)}
    results, features = solve(t, ops)
    targets = [
        int(x)
        for x in results
        if x.denominator == 1 and 6 <= x <= 250 and x not in t.values()
    ]
    if not targets:
        raise ValueError("no suitable target")
    goal = r.choice(targets)
    w, f = results[goal]
    mix = len(set(w) & set(CALC))
    features.update(
        fraction=f, operator_count=mix, complexity=2 * (n - 3) + mix + int(f)
    )
    if expr(t, ops, w) != goal:
        raise AssertionError("witness")
    a = next(i for i, x in enumerate(w) if x == ")")
    group = w[a - 4 : a + 1]
    mid = CALC[group[2]](Fraction(t[group[1]]), Fraction(t[group[3]]))
    root = None
    depth = 0
    for x in w:
        depth += (x == "(") - (x == ")")
        if depth == 1 and x in CALC:
            root = x
    return (
        "expression",
        dict(tokens=t, ops=ops, target=goal, prompt=f"Make {goal}"),
        dict(
            value=goal,
            witness=w,
            worked=display(t, w) + f" = {goal}",
            hints=[f"Try ending with {root}", display(t, group) + f" = {mid}"],
        ),
        features,
        [sorted(t.values()), ops, goal],
    )


def arithmetic(c, r):
    op = r.choice(c.ops)
    hi = (
        c.high
        or ([5, 9, 12, 18, 25] if op == "*" else [9, 25, 60, 100, 250])[c.level - 1]
    )
    lo = c.low
    if op == "/":
        b = r.randint(max(1, lo), min(hi, max(10, lo)))
        q = r.randint(max(int(lo > 0), (lo + b - 1) // b), hi // b)
        a = b * q
    else:
        a, b = r.randint(lo, hi), r.randint(lo, hi)
    if c.signed and r.randrange(2):
        a = -a
    if op == "-" and not c.signed and a < b:
        a, b = b, a
    value = {"+": a + b, "-": a - b, "*": a * b, "/": a // (b or 1)}[op]
    if CALC[op](Fraction(a), Fraction(b)) != value:
        raise AssertionError("arithmetic")
    carry = count = 0
    for x, y in zip(str(abs(a)).zfill(3)[::-1], str(b).zfill(3)[::-1]):
        carry = int(
            int(x) + int(y) + carry >= 10 if op == "+" else int(x) - carry < int(y)
        )
        count += carry
    if op not in "+-":
        count = 0
    digits = [len(str(abs(a))), len(str(b))]
    features = dict(
        digits=digits,
        carry_or_borrow=count,
        complexity=sum(digits) + count + 2 * (op in "*/"),
        completeness="exact",
    )
    prompt = f"{a} {dict(zip('+-*/', '+−×÷'))[op]} {b}"
    check = {
        "+": f"{value} − {b} = {a}",
        "-": f"{value} + {b} = {a}",
        "*": f"{a} × {b // 2} + {a} × {b - b // 2} = {value}",
        "/": f"{value} × {b} = {a}",
    }[op]
    return (
        OPS[op],
        dict(prompt=prompt, left=a, right=b, operator=op),
        dict(value=value, worked=f"{prompt} = {value}. Check with {check}"),
        features,
        [op, sorted([a, b]) if op in "+*" else [a, b]],
    )


def predict(v):
    # Each non-degenerate family is determined by the initial terms.
    matches = {}
    d = [y - x for x, y in zip(v, v[1:])]
    if len(set(d)) == 1 and abs(d[0]) <= 12:
        matches["arithmetic"] = v[-1] + d[0]
    for k in (2, 3):
        if all(y == x * k for x, y in zip(v, v[1:])):
            matches["geometric"] = v[-1] * k
    dd = [y - x for x, y in zip(d, d[1:])]
    if len(set(dd)) == 1 and abs(dd[0]) <= 6:
        matches["quadratic"] = v[-1] + d[-1] + dd[0]
    if len(v) >= 4:
        steps = [v[2] - v[0], v[3] - v[1]]
        if max(map(abs, steps)) <= 12 and all(
            v[i] - v[i - 2] == steps[i % 2] for i in range(2, len(v))
        ):
            matches["alternating"] = v[-2] + steps[len(v) % 2]
    return matches


def sequence(c, r):
    family = (
        c.family if c.family != "mixed" else r.choice(FAMILIES[: min(4, c.level + 1)])
    )

    def step():
        return r.randint(1, min(12, c.level * 3)) * (
            -1 if c.signed and r.randrange(2) else 1
        )

    a, b, d, e, k, u = (
        r.randint(1, 10 * c.level),
        r.randint(1, 30),
        step(),
        step(),
        r.choice([2, 3]),
        r.randint(1, c.level + 1),
    )
    if c.signed:
        a = -a
    v = [
        {
            "arithmetic": a + d * i,
            "quadratic": a + d * i + u * i * (i - 1) // 2,
            "geometric": a * k**i,
            "alternating": (b + e * (i // 2) if i % 2 else a + d * (i // 2)),
        }[family]
        for i in range(7)
    ]
    if max(map(abs, v)) > 9999:
        raise ValueError("range")
    goal = v.pop()
    matches = predict(v)
    if set(matches.values()) != {goal}:
        raise ValueError("ambiguity")
    reason = {
        "arithmetic": f"Add {d} each time. {v[-1]} + ({d})",
        "geometric": f"Multiply by {k}. {v[-1]} × {k}",
        "quadratic": f"Gaps grow by {u}. {v[-1]} + ({d + 5 * u})",
        "alternating": f"Odd positions add {d}, even positions add {e}. {v[-2]} + ({d})",
    }[family]
    wrong = list(
        dict.fromkeys(
            x
            for x in [
                v[-1] + v[-1] - v[-2],
                v[-1] + d,
                v[-1] * 2,
                goal + d,
                goal - d,
                goal + 1,
                goal - 1,
                goal + 2,
                goal - 2,
            ]
            if x != goal and (-9999 if c.signed else 0) <= x <= 9999
        )
    )
    choices = r.sample(wrong, 3) + [goal]
    r.shuffle(choices)
    return (
        "pattern",
        dict(prompt=", ".join(map(str, v)) + ", ?", terms=v, choices=choices),
        dict(value=goal, worked=f"{reason} = {goal}"),
        dict(
            family=family,
            matches=list(matches),
            index=6,
            magnitude=max(map(abs, v)),
            complexity=1 + FAMILIES.index(family) + int(abs(goal) > 100),
            completeness="configured families",
        ),
        [v, goal],
    )


def generate(c, index=0, retry=0):
    seed = hashof([c.seed, index, retry, "v1"])
    skill, pub, sol, features, key = {
        "arithmetic": arithmetic,
        "sequence": sequence,
        "target_expression": expression,
    }[c.template](c, random.Random(seed))
    cfg = hashof(c.model_dump(exclude={"seed", "count"}))
    level = max(1, min(5, features["complexity"] - (c.template == "arithmetic")))
    return dict(
        puzzle_id=str(UUID(hashof([seed, cfg])[:32])),
        seed=seed,
        config_hash=cfg,
        generator_version="1",
        config=c.model_dump(exclude={"seed", "count"}),
        template_id=c.template,
        primary_skill=skill,
        level=c.level,
        estimated_level=level,
        rubric_version="1",
        features=features,
        public_payload=pub,
        solution=sol,
        validation="valid",
        fingerprint=hashof([c.template, key]),
    )


def batch(c, seconds=12):
    seen = set()
    items = []
    times = []
    reasons = {}
    start = time.perf_counter()
    for i in range(c.count):
        t = time.perf_counter()
        if t - start >= seconds:
            break
        try:
            p = generate(c, i)
            if p["fingerprint"] in seen:
                raise ValueError("duplicate")
            seen.add(p["fingerprint"])
            items.append(p)
        except (ValueError, TimeoutError, AssertionError) as ex:
            reason = "resource_limit" if isinstance(ex, TimeoutError) else str(ex)
            reasons[reason] = reasons.get(reason, 0) + 1
        times.append((time.perf_counter() - t) * 1000)
    elapsed = time.perf_counter() - start
    return dict(
        schema_version="1.0",
        generator_version="1",
        config=c.model_dump(),
        seed=c.seed,
        items=items,
        requested_count=c.count,
        attempted_count=len(times),
        accepted_count=len(items),
        rejected_count=len(times) - len(items),
        reasons=reasons,
        duplicate_count=reasons.get("duplicate", 0),
        unknown_count=reasons.get("resource_limit", 0),
        unattempted_count=c.count - len(times),
        status="complete" if len(items) == c.count else "partial",
        elapsed_ms=elapsed * 1000,
        rate=len(times) / elapsed,
        p50_ms=median(times),
        p95_ms=sorted(times)[int(0.95 * (len(times) - 1))],
        witness_failures=reasons.get("witness", 0) + reasons.get("arithmetic", 0),
        completeness=sorted(set(p["features"]["completeness"] for p in items)),
    )
