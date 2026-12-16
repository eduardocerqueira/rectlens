# syntax=docker/dockerfile:1
# rectlens: web UI + API in one image. Python 3.13 and Node 24 match the Nix dev shell.

# 1) Build the web UI
FROM node:24-trixie-slim AS ui
RUN npm install --global pnpm@11 --no-fund --no-audit
WORKDIR /src/frontend
COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
RUN pnpm build

# 2) Install the backend into a self-contained virtualenv
FROM ghcr.io/astral-sh/uv:python3.13-trixie-slim AS backend
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never UV_PROJECT_ENVIRONMENT=/app/.venv
WORKDIR /src/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY VERSION /src/VERSION
COPY backend/ ./
RUN uv sync --locked --no-dev --no-editable

# 3) Runtime: no build tools, non-root
FROM python:3.13-slim-trixie
LABEL org.opencontainers.image.title="rectlens" \
      org.opencontainers.image.description="Intersection, containment and adjacency analysis for rectangles" \
      org.opencontainers.image.source="https://github.com/eduardocerqueira/rectlens"
RUN useradd --create-home --uid 10001 rectlens && mkdir /data && chown rectlens /data
COPY --from=backend /app/.venv /app/.venv
COPY --from=ui /src/frontend/dist /app/static
ENV PATH=/app/.venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    RECTLENS_HOST=0.0.0.0 \
    RECTLENS_PORT=8000 \
    RECTLENS_STATIC_DIR=/app/static \
    RECTLENS_DATA_DIR=/data
USER rectlens
VOLUME ["/data"]
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=2)"]
CMD ["rectlens-api"]
