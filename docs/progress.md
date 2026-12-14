# Build journal
0. Empty Windows repository. Using root Next app, pnpm, pip venv, SQLAlchemy with SQLite local fallback because docker and psql are unavailable.
SQLite alembic upgrade head and pytest -q passed (guest issuance, 401, identity). Full browser shell audit follows gameplay.
1. pytest -q passed 5 tests after correcting ambiguous test fixture to fit lane step bound 12. CLI accepted 4373/10000 arithmetic, 664/1000 sequence and 500/500 expression. See benchmarks for rejection reasons.
2. API suite 6 passed, Chromium diagnostic through 8-question practice and profile passed at 390x844 via playwright test. SQLite, no host data.
3. All games completed in Chromium. Fixed busy pass control and test assumption that blocked players still act. 4. PostgreSQL fresh migration + 9 pytest passed. Playwright Studio export passed on current API after stale process returned 404. Replay, heuristic estimates and exact puzzle inspection added.


5. Host integration seam. Implemented packages/host-bridge, packages/contracts, api/host.py and app/Host.tsx. Fixture validation, import replay, callback capability and version tests passed. Simulated practice was excluded from the real profile in the browser. Incoming fixture data stays local. No authorization or live connection exists.

6. Release verification. Ran Ruff format and checks, pytest against SQLite and PostgreSQL, pnpm lint, pnpm check, pnpm test, pnpm contracts, pnpm benchmark and pnpm build. The production build passed nine Chromium tests against PostgreSQL in 36.9 seconds. Python had 17 passing tests with 92% coverage including tests. Vitest had three passing tests. A reduced-motion rule originally removed SVG translations and a fixed navigation region could obscure Studio controls. Restricted the motion treatment, separated the mobile scroll area and verified captures at 360, 390, 768 and 1440 px. Also checked 320 px. Added a distinct numeric chip treatment and keyboard shortcuts. Isolated the test database and confirmed the benchmark engine hash. Temporary PostgreSQL stopped after testing. See testing.md for scope, measurements and warnings.

Outstanding external gates include CI on GitHub, container smoke test, owner-authorized public deployment, physical accessibility checks, human pilot and approval for any real host integration. See deployment.md, integration.md and demo.md. No optional P1 work was required for these paths.

Final default-mode check. Repeated the full nine-test Chromium suite on the SQLite-backed local preview. All nine passed in 38.1 seconds. GET /ready returned true and the web root returned 200.

## Skill map and test layout
Added an interactive four-axis diagnostic review and six-axis Insights map. The adjustable goal starts at 80 and resets on leaving the view. Missing evidence leaves gaps. Isolated the Home card selector from active gameplay and grouped answer controls. Verified the production build, lint, TypeScript, four Vitest checks and all nine Chromium tests. Browser assertions cover topic selection, goal distance, missing axes and diagnostic control bounds at five viewport sizes from 320 to 1440 px. [Example test run](screenshots/skill-map-390.png) uses automated answers.
