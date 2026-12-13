# FastAPI service. Build context: repository root.
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv

# The API depends on the shared engine package by relative path, so keep the repo layout.
WORKDIR /src/apps/api
COPY packages/engine/ /src/packages/engine/
COPY apps/api/pyproject.toml apps/api/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project --no-editable

COPY apps/api/ ./
RUN uv sync --frozen --no-dev --no-editable \
 && useradd --uid 10001 --no-create-home app && chown -R app /src
USER app
ENV PATH="/src/apps/api/.venv/bin:$PATH"
EXPOSE 8000
# Only Caddy can reach this port on the internal network, so trusting its forwarded headers is safe.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
