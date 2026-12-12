FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.7 /uv /usr/local/bin/uv
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PATH="/srv/.venv/bin:$PATH"
WORKDIR /srv
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project && useradd --create-home --uid 10001 nexus
COPY api ./api
USER nexus
CMD ["sh","-c","exec uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
