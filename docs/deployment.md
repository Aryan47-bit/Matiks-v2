# Deployment runbook

The local production build has been exercised. Public deployment requires an owner-selected account, repository access, approval to publish and a hosting budget. Check current [Vercel plan terms](https://vercel.com/docs/plans/hobby), [function limits](https://vercel.com/docs/functions/limitations) and [Vercel Services](https://vercel.com/docs/services) before selecting a plan.

## Primary path: Vercel Services (`matiksv2.vercel.app`)

The root [vercel.json](../vercel.json) configures two Vercel Services in one project:

- `web` (`framework: "nextjs"`, `root: "."`) serves the frontend and `/api/lab/[...path]` proxy, and receives `LAB_SERVICE_URL` via a private service binding to `backend`.
- `backend` (`framework: "fastapi"`, `root: "."`, `entrypoint: "api/main.py"`) stays internal (no public rewrite), runs on Python 3.14 (`.python-version`) with runtime dependencies declared in [pyproject.toml](../pyproject.toml) (matched with [requirements.txt](../requirements.txt)), and disables FastAPI CDN static collection via `[tool.vercel.fastapi.static] cdn = false`.

1. Provision a managed PostgreSQL database (for example Neon or Vercel Postgres) with TLS enabled.
2. Generate two distinct 48-byte URL-safe secrets by running `python -c "import secrets; print(secrets.token_urlsafe(48))"` twice in a private terminal. Do not commit them.
3. In the Vercel project settings (`matiksv2.vercel.app`) configure these server-side Environment Variables for Production and Preview:
   - `DATABASE_URL` (or `POSTGRES_URL` from a Vercel database integration; `postgres://`, `postgresql://`, and `postgresql+psycopg://` schemes are all normalized automatically).
   - `LAB_PROXY_SECRET` (32+ chars, shared between `web` and `backend`).
   - `LAB_SESSION_SECRET` (32+ chars, distinct from `LAB_PROXY_SECRET`; rotation invalidates guest credentials).
   - Optional: `DEMO_MODE=true`, `STUDIO_BATCH_LIMIT=100`, `ALLOWED_ORIGINS` (defaults automatically to `https://matiksv2.vercel.app` and active Vercel deployment/preview URLs).
   - `LAB_SERVICE_URL` is injected automatically at runtime by the service binding in `vercel.json` and must not be set manually.
4. Schema initialization: on hosted Vercel environments (`VERCEL_ENV` in `preview`/`production`), the FastAPI service automatically verifies and initializes missing schema tables under a PostgreSQL advisory lock on cold start, or you can pre-apply [bootstrap-postgres.sql](../migrations/bootstrap-postgres.sql) / `alembic upgrade head`.
5. Keep `.vercelignore` excluding `/api/test_*.py`, `/api/conftest.py`, `/e2e/`, `/benchmarks/`, local databases, and `.env*` while keeping `app/api/` and `api/` included.

## Alternative path: Separate Docker/Render API + Vercel Web

1. Place the reviewed source in an approved repository. Reserve a web domain. Provision managed PostgreSQL in the API region with a dedicated role, TLS verification, backups and restricted ingress. Keep the database URL on the backend. Change the scheme to `postgresql+psycopg://` and retain provider-specific TLS parameters. Test restoration against a disposable database before upgrading.
2. Create a [Render web service](https://render.com/docs/web-services) from the repository root using the supplied Dockerfile. Set `APP_ENV=production`, `DATABASE_URL`, `LAB_PROXY_SECRET`, `LAB_SESSION_SECRET`, `DEMO_MODE=true` and `STUDIO_BATCH_LIMIT=100` initially. Use one instance and one process. Its command runs `alembic upgrade head` and then `uvicorn api.main:app --host 0.0.0.0 --port $PORT --no-access-log`. Use `/ready` for readiness and `/health` for liveness.
3. On the Next.js host set `APP_ENV=production`, `LAB_PROXY_SECRET`, `API_INTERNAL_URL` to the HTTPS API origin without a trailing slash, and `ALLOWED_ORIGINS` to the exact HTTPS web origin. Comma-separate additional reviewed origins without spaces. These variables are server-only. No LLM key is used.

## Verification & rollback

1. Require HTTPS. Ensure the edge overwrites `X-Real-IP`, rejects spoofed forwarding headers and enforces request rate and size limits. API calls require `x-proxy`. Do not expose backend credentials through previews, access logs or `NEXT_PUBLIC` variables. Check `Secure`, `HttpOnly`, `SameSite=Lax` cookies and `no-store` on guest responses. Rate counters are per process; add a shared limiter before horizontal scaling.
2. On a fresh phone and a private browser run the diagnostic, review, targeted practice, all games, daily mix, Studio validation and JSON export, fixture callback, deletion and a foreign-session denial. Repeat with network delay and a cold backend. Inspect console errors and compare actual action latency with local results. Record the URL and measurements only after this succeeds.
3. For rollback disable public routing, restore the prior application version and use the verified database backup if schema compatibility requires it. The initial Alembic downgrade drops the tables. Never run it against live guest data as a routine rollback.

The public demo should disclose server storage, guest expiry, service-provider log policy and the project's independent status. Keep detailed hosting logs and voluntary research data separate.
