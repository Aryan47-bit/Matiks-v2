import argparse
import hashlib
import json
import os
import platform
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

from .mathlab import Config, batch

p = argparse.ArgumentParser()
for k in ["template", "seed", "output"]:
    p.add_argument("--" + k, required=True)
for k in ["level", "count"]:
    p.add_argument("--" + k, type=int, required=True)
a = p.parse_args()
assert 1 <= a.count <= 10000
c = Config(template=a.template, level=a.level, seed=a.seed).model_copy(
    update={"count": a.count}
)
r = batch(c, 600)
r.pop("items")
commit = subprocess.run(
    ["git", "rev-parse", "--verify", "HEAD"], capture_output=True, text=True
)
r.update(
    engine_sha256=hashlib.sha256(
        Path(__file__).with_name("mathlab.py").read_bytes()
    ).hexdigest(),
    platform=platform.platform(),
    python=platform.python_version(),
    cpu=platform.processor() or os.cpu_count(),
    utc=datetime.now(UTC).isoformat(),
    commit=commit.stdout.strip() or "uncommitted initial workspace",
    command="python -m api.benchmark " + " ".join(sys.argv[1:]),
)
out = Path(a.output)
out.parent.mkdir(exist_ok=True, parents=True)
data = json.dumps(r, indent=2)
out.with_suffix(".json").write_text(data)
out.with_suffix(".md").write_text(
    "# " + a.template + "\n\n```json\n" + data + "\n```\n"
)
print(a.template, r["accepted_count"], r["elapsed_ms"], r["reasons"])
