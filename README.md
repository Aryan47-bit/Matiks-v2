# Matiks Lab

Unofficial concept · Not affiliated with Matiks

Play a solo diagnostic, review first attempts, start a focused practice plan and inspect the exact puzzle in Studio. The demo includes Number Nexus against a simulated bot, Equation Rush and Sequence Shift. The standalone app uses real guest activity. The host simulator reads a synthetic event.

[Phone screenshot](docs/screenshots/home-390.png) · [Desktop](docs/screenshots/home-1440.png) · [Keypad](docs/screenshots/diagnostic-360.png) · [Studio](docs/screenshots/studio-390.png)

## Run locally

Use Python 3.14, Node 24 and pnpm 10.34.9. On a fresh checkout run these commands from the repository root. The default development database is SQLite. No external API keys or accounts are needed.

```powershell
python -m venv .venv
$env:Path="$PWD\.venv\Scripts;$env:Path"
python -m pip install -r requirements.txt
alembic upgrade head
python -m api.seed_demo
python -m uvicorn api.main:app --port 8000 --no-access-log
```

In a second PowerShell terminal from the same directory run

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd dev
```

Open [localhost:3000](http://localhost:3000). Check [health](http://localhost:8000/health) and [migration readiness](http://localhost:8000/ready). If pnpm is missing, install it with `npm install -g pnpm@10.34.9`. For macOS or Linux use `python3 -m venv .venv`, `source .venv/bin/activate` and substitute `pnpm` for `pnpm.cmd`. The API reads process environment variables. Next loads local web variables automatically. Keep API secrets out of web builds.

For PostgreSQL, first run `docker compose up -d db`. In the API terminal set `$env:DATABASE_URL="postgresql+psycopg://lab:local@127.0.0.1:5432/lab"` before migrating and starting. On a POSIX shell use `export DATABASE_URL=...`. The Compose database binds only to loopback. The read-only demo fixture ships with the repository. Its validation command can run repeatedly. Each simulator guest gets an isolated import.

## Verify

Activate the virtual environment or set the PowerShell path as above. Keep API and web running for Playwright only. Stop the web dev server before building.

```powershell
ruff check api migrations
ruff format --check api migrations
python -m pytest -q --cov=api
pnpm.cmd lint
pnpm.cmd check
pnpm.cmd test
pnpm.cmd contracts
pnpm.cmd benchmark
pnpm.cmd build
pnpm.cmd start
```

In a separate terminal run `pnpm.cmd exec playwright install chromium`, `pnpm.cmd e2e`, then `node scripts/audit.mjs` on the local production build. Use an isolated PostgreSQL database with `LAB_TEST_DATABASE_URL` to run the API tests on PostgreSQL. Pytest otherwise migrates a temporary SQLite database. Never point tests at user data. The benchmark needs no database.

Profile → Delete guest & reset removes this guest and creates a new one. For a full local SQLite reset, stop the API, confirm that DATABASE_URL is unset, then run `Rename-Item -LiteralPath .\lab.db -NewName lab.backup.db -Confirm` and `alembic upgrade head`. Preserve backups securely.

## Explore

- Try [the diagnostic](http://localhost:3000/diagnostic), [Arcade](http://localhost:3000/arcade), [Studio](http://localhost:3000/studio) and [simulated host](http://localhost:3000/embed).
- [Architecture and math](docs/architecture.md), [proposed host contract](docs/integration.md), [OpenAPI](packages/contracts/openapi.json), [deployment](docs/deployment.md).
- [Design notes](docs/design-reference.md), [tests and limitations](docs/testing.md), [progress](docs/progress.md), [product brief](docs/product-brief.md), [demo and pilot](docs/demo.md).

The model uses heuristic difficulty, with separate timed and untimed evidence. All intervals are illustrative. Server timing includes network delay. There is no real Matiks API, user rating, hosted deployment, public leaderboard, payment, analytics tracker or live human opponent. Deployment, brand approval and a voluntary pilot remain owner decisions.
