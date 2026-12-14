# Verification record

Windows 11, Python 3.14.10, Node 24.13.1, pnpm 10.34.9 and local Playwright Chromium. Reproduction commands are in [README](../README.md).

- Fresh Alembic migration tested against SQLite and a disposable password-protected PostgreSQL instance on loopback. Ruff check and format passed. 17 Python tests passed. PostgreSQL coverage with `pytest -q --cov=api` was 92% including tests. Math and Nexus each reached 95%, the session service 94% and skills 100%. A Starlette TestClient deprecation warning remains.
- TypeScript strict check, ESLint, Next production webpack build and generated contracts succeeded. Three Vitest tests passed covering the bridge and React Arcade entry. The installed Vite version warns about future native config loading.
- Nine Chromium tests passed on the production build with PostgreSQL. Tests cover all three games, diagnostic to practice and updated evidence, bot turns and reload, Rush syntax and wrong totals, independent enumeration of a valid three-number solution, hints, exact inspection, Studio export parsing, simulated host, foreign guests, CSRF and deletion. Browser layouts use touch emulation and reduced motion at 320×640, 360×800, 390×844, 768×1024 and 1440×900. See [screenshots](screenshots/). API tests cover timeouts, malformed requests, stale versions, retries, rollback and concurrent moves.
- [Browser measurement](../benchmarks/browser.json) used a new Chromium context against a warm local production build with 70 ms simulated latency and 1.5 MB/s downstream. Navigation through start to visible diagnostic keypad took 1,329 ms. Across 36 unthrottled local submissions through the web proxy the p95 was 24.9 ms. This is one machine and one run. It includes no hosted latency or CPU throttling.

## Generator run

Run `pnpm benchmark` for the three exact commands. The CLI runs independently of the database. Each candidate includes generation and validation in its measured duration.

| Template | Level | Attempted | Accepted | Duplicates | Other rejection | p50 / p95 ms | Total ms |
| --- | --- | ---: | ---: | ---: | --- | --- | ---: |
| [Arithmetic](../benchmarks/arithmetic.json) | 4 | 10000 | 4373 | 5627 | 0 | 0.034 / 0.068 | 410.1 |
| [Expression](../benchmarks/expression.json) | 3 | 500 | 500 | 0 | 0 | 6.225 / 10.897 | 3316.2 |
| [Sequence](../benchmarks/sequence.json) | 3 | 1000 | 664 | 243 | 93 outside bounds | 0.047 / 0.084 | 55.6 |

No witness failures or resource limits were recorded in these runs. The expression sample used four tokens. Five-token workloads can hit resource limits. Arithmetic yield reflects the small operand space, especially for division. Each artifact records the parent HEAD and a hash of the actual engine file because this work was uncommitted when measured. The fixed seed reproduces content on the tested interpreter. Timing and exhausted budgets can vary.

## Remaining verification and limits

- No physical handset, native WebView, screen reader, hosted service, full zoom/virtual-keyboard matrix, hosted backup restore, independent security assessment, or human playtest was run. Docker and GitHub Actions were unavailable locally. The workflow includes a secret scan that has not run here.
- Compact architecture uses a single web app and a single Python package. Domain rules and generators are separated from HTTP handlers. The session service coordinates database work and transitions. Skill snapshots are recomputed. A subset of response payloads uses open JSON fields, and the TypeScript client adds handwritten view types. The simulator callback log is in memory. Only the bundled fixture is accepted.
- Guest timers use server timestamps and include network latency. Only accepted actions persist. An unfinished keypad draft can be lost on reload. A bot or deadline transition takes effect on a subsequent request. The default web history shows the latest 25 sessions. Practice can repeat an item if the recent pool exhausts the retry budget.
- The app is a prototype with a single-process limiter. Production rollout still requires the checks in [deployment](deployment.md). Optional multiplayer, installable PWA, LLM coaching, external history import, animated replay and background jobs are outside this build.
