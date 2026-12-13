# Celery worker and beat scheduler (same image, different command). Build context: repository root.
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
WORKDIR /app

COPY apps/worker/pyproject.toml apps/worker/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY apps/worker/ ./
RUN useradd --uid 10001 --create-home app && chown -R app /app
USER app
ENV PATH="/app/.venv/bin:$PATH"
CMD ["celery", "-A", "worker.celery_app", "worker", "--loglevel=INFO", "-Q", "default,executions"]
