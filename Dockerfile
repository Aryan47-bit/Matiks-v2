FROM python:3.14-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY api api
COPY packages/contracts/duel.json packages/contracts/
COPY migrations migrations
COPY alembic.ini .
USER 65534
CMD ["sh","-c","alembic upgrade head && exec uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-8000} --no-access-log"]
