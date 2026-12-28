FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=8686

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py seed_data.py turso_db.py accounting_engine.py AGENTS.md CHANGELOG.md README.md ./
COPY static ./static
COPY snapshots ./snapshots

RUN mkdir -p /app/data /app/snapshots

EXPOSE 8686

CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8686}"]
