from hypothesis import given
from hypothesis import strategies as st

from . import nexus as n
from .test_flow import client, cmd


@given(st.integers())
def test_board(seed):
    b = n.board(seed)
    assert b[1:12] == b[23:12:-1] and b[12]["level"] >= 2
    assert n.moves(b, 1) == [1, 5] and n.outcome(b).startswith("Draw")
    for kind in ("Balanced", "Expert", "Beginner"):
        assert n.bot(b, kind, seed)[0] in [19, 23]
    for t in b:
        t["owner"] = 2
    assert not n.moves(b, 1) and not n.moves(b, 2)


def test_match(monkeypatch):
    monkeypatch.setattr(n, "DELAY", 0)
    c = client()
    s = c.post("sessions", json={"game_id": "nexus"}).json()
    url = "sessions/" + s["id"]

    def play(k, **kw):
        return c.post(url + "/actions", json=cmd(s, k, **kw))

    assert play("select_tile", tile_id=6).status_code == 422
    for i in range(12):
        if s["status"] == "completed":
            break
        if i < 2:
            tile = s["legal"][0]
            s = play("select_tile", tile_id=tile).json()
            q = s["question"]
            a, b = q["left"], q["right"]
            ans = {"+": a + b, "-": a - b, "*": a * b, "/": a // b}[q["operator"]]
            s = play("submit_answer", answer=str(ans + i)).json()
            assert s["board"][tile]["owner"] == 1 - i
        else:
            s = play("pass").json()
        s = c.get(url).json()
    assert s["index"] == 12
    assert s["status"] == "completed" and play("pass").status_code == 409
