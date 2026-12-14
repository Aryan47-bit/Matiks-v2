from .test_flow import client, cmd


def test_fresh_and_timed():
    c = client()
    first = c.post("practice/plans", json=dict(skill="addition", count=8)).json()
    path = "practice/plans/" + first["id"]
    s = c.post(path + "/start").json()
    assert c.post(path + "/start").json()["id"] == s["id"]
    url = "sessions/" + s["id"]
    prompts = []
    levels = []
    for _ in range(8):
        q = s["question"]
        prompts.append(q["prompt"])
        levels.append(s["level"])
        assert "solution" not in str(s)
        s = c.post(
            url + "/actions", json=cmd(s, answer=str(q["left"] + q["right"]))
        ).json()
        if s["phase"] == "feedback":
            s = c.post(url + "/actions", json=cmd(s, "next")).json()
    assert s["after"]["n"] == 8 and len(set(prompts)) == 8
    assert all(abs(a - b) <= 1 for a, b in zip(levels, levels[1:]))
    assert max(levels) > min(levels)
    assert len(c.get(path).json()["config"]["puzzle_ids"]) == 8
    assert (
        c.get("intelligence/profile?timed=true").json()["stats"]["addition"]["n"] == 0
    )
    assert c.get("intelligence/profile").json()["suggested"] == "addition"
    r = c.get(url + "/review").json()
    pid = r["rows"][0]["puzzle_id"]
    assert (
        c.get(url + "/puzzles/" + pid).json()["public_payload"]["prompt"] == prompts[0]
    )
    assert client().get(url + "/puzzles/" + pid).status_code == 404


def test_private():
    c = client()
    assert c.post("sessions", json=dict(game_id="rush", seed="a")).status_code == 422
    assert c.post("sessions", content="q" * 40000).status_code == 413
    assert c.get("me", headers={"x-proxy": "bad"}).status_code == 403
    assert c.get("sessions/does-not-exist").status_code == 404
    assert c.patch("me/preferences", json={"sound": True}).json()["sound"]
    assert c.get("me").json()["preferences"]["sound"]
