from fastapi.testclient import TestClient

from .main import app, proxy


def test_guest():
    c = TestClient(app, headers={"x-proxy": proxy})
    assert c.get("/ready").is_success
    assert c.get("/v1/me").status_code == 401
    t = c.post("/v1/guests").json()["token"]
    assert c.get("/v1/me", headers={"x-token": t}).json()["preferences"] == {}
