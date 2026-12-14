from uuid import uuid4

from .test_guest import TestClient, app, proxy


def client():
    c = TestClient(app, headers={"x-proxy": proxy})
    c.headers["x-token"] = c.post("/v1/guests").json()["token"]
    c.base_url = "http://testserver/v1/"
    return c


def cmd(s, kind="submit_answer", **kw):
    return dict(
        expected_version=s["version"],
        client_action_id=str(uuid4()),
        action=dict(type=kind, challenge_id=s.get("challenge_id"), **kw),
    )


def test_loop():
    c = client()
    s = c.post("sessions", json={"game_id": "diagnostic"}).json()
    path = "sessions/" + s["id"]
    assert client().get(path).status_code == 404
    for i in range(12):
        assert "solution" not in str(s)
        b = cmd(s, answer="999999")
        s = c.post(path + "/actions", json=b).json()
        assert c.post(path + "/actions", json=b).json()["duplicate"]
        b["action"]["answer"] = "3"
        assert c.post(path + "/actions", json=b).status_code == 409
        b["client_action_id"] = str(uuid4())
        assert c.post(path + "/actions", json=b).status_code == 409
    r = c.get(path + "/review").json()
    assert sorted(x["n"] for x in r["stats"].values()) == [0, 0, 3, 3, 3, 3]
    p = c.post(
        "practice/plans",
        json=dict(source_session_id=r["id"], skill="division", count=1),
    ).json()
    s = c.post("practice/plans/" + p["id"] + "/start").json()
    q = s["question"]
    s = c.post(
        "sessions/" + s["id"] + "/actions",
        json=cmd(s, answer=str(q["left"] // q["right"])),
    ).json()
    assert s["before"]["n"] == 3 and s["after"]["n"] == 4
    assert len(c.get("me/export").json()["observations"]) == 13
    assert c.delete("me").is_success
    assert c.get("me").status_code == 401


def test_studio():
    c = client()
    for template in ["arithmetic", "sequence", "target_expression"]:
        cfg = dict(template=template, seed="abc", count=10)
        r = c.post("studio/batches", json=cfg).json()
        name = "studio/batches/" + r["id"] + "/export"
        assert client().get(name).status_code == 404
        assert (
            r["items"]
            == c.get(name).json()["items"]
            == c.post("studio/batches", json=cfg).json()["items"]
        )
        plan = c.post("practice/plans", json={"batch_id": r["id"]}).json()
        s = c.post("practice/plans/" + plan["id"] + "/start").json()
        assert (
            s["question"] == r["items"][0]["public_payload"]
            and s["provenance"] == "studio"
        )
    assert (
        c.post("studio/batches", json={"seed": "abc", "count": 1001}).status_code == 422
    )


def test_host():
    from .host import fixture

    c = client()
    body = fixture.model_dump(mode="json")

    def send(x):
        return c.post("host/fixture/events", json=x)

    assert send(dict(body, schema_version="2")).status_code == 422
    assert (
        send(dict(body, coverage=dict(observations_complete=True))).status_code == 422
    )
    r = send(body).json()
    assert send(body).json()["duplicate"]
    p = c.post(
        "practice/plans", json=dict(import_id=r["id"], skill="division", count=1)
    ).json()
    s = c.post("practice/plans/" + p["id"] + "/start").json()
    assert s["provenance"] == "fixture"
    c.post(
        "sessions/" + s["id"] + "/actions", json=cmd(s, answer="1")
    ).raise_for_status()
    assert c.get("intelligence/profile").json()["stats"]["division"]["n"] == 0
