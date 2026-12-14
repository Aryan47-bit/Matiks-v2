import itertools
import operator
from fractions import Fraction

import pytest
from hypothesis import given
from hypothesis import strategies as st

from .mathlab import FAMILIES, Config, batch, expr, generate, predict, solve


@given(st.integers(), st.sampled_from(list("+-*/")), st.booleans())
def test_number(seed, op, sign):
    c = Config(seed=str(seed), ops=op, signed=sign, low=0)
    p = generate(c)
    assert generate(c) == p
    a, b = p["public_payload"]["left"], p["public_payload"]["right"]
    if op == "/":
        assert b and a % b == 0
    assert p["solution"]["value"] == dict(
        zip("+-*/", [operator.add, operator.sub, operator.mul, operator.truediv])
    )[op](a, b)


def test_examples():
    for values, target in [([6, 4, 2, 3], 24), ([7, 5, 2, 3], 42)]:
        assert (
            expr(
                dict(zip("abcd", values)),
                "+-*",
                list("(a+b" + ("-" if target == 24 else "+") + "c)*d"),
            )
            == target
        )
    assert expr(dict(a=1, b=3, c=3), "*/", list("a/b*c")) == 1
    for bad in [
        "a/a",
        "a",
        "ab",
        "a+b+c",
        "a^b",
        "a/b",
        "a**b",
        "(a+b",
        "(" * 14 + "a+b" + ")" * 14,
    ]:
        with pytest.raises(ValueError):
            expr(dict(a=2, b=0), "+*/", list(bad))


def ref(xs):
    if len(xs) == 1:
        return set(xs)
    out = set()
    for a, b, *rest in itertools.permutations(xs):
        for x in [a + b, a - b, a * b] + ([a / b] if b else []):
            out.update(ref(rest + [x]))
    return out


@given(st.lists(st.integers(1, 9), min_size=3, max_size=3))
def test_solver(xs):
    results, _ = solve(dict(zip("abc", xs)), "+-*/")
    assert set(results) == ref(list(map(Fraction, xs)))
    for x, (stream, _) in results.items():
        assert expr(dict(zip("abc", xs)), "+-*/", stream) == x


def test_patterns():
    assert len(set(predict([1, 3, 6, 10]).values())) > 1
    for f in FAMILIES:
        r = batch(
            Config(seed="x", template="sequence", family=f, signed=True, count=30)
        )
        assert r["accepted_count"] > 10
        for p in r["items"]:
            v = p["public_payload"]
            assert (
                len(set(v["choices"])) == 4 and p["solution"]["value"] in v["choices"]
            )
            assert f in predict(v["terms"])
    assert batch(Config(seed="x", high=2, low=2, count=4, ops="+"))["reasons"] == {
        "duplicate": 3
    }
