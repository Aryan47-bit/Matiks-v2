import json
from pathlib import Path

from .contracts import BatchResult
from .host import Duel
from .main import app

for name, schema in [
    ("openapi", app.openapi()),
    ("duel.schema", Duel.model_json_schema()),
    ("batch.schema", BatchResult.model_json_schema()),
]:
    Path("packages/contracts/" + name + ".json").write_text(
        json.dumps(schema, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
        newline="\n",
    )
