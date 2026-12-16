#!/usr/bin/env bash
# Development mode: the API reloads on save, the web UI hot-reloads on Vite.
# Configure with RECTLENS_HOST, RECTLENS_PORT and RECTLENS_LOG_LEVEL.
source "$(dirname "$0")/lib.sh"
require uv pnpm curl

# Monitoring data survives restarts (unset = in memory).
export RECTLENS_DATA_DIR="${RECTLENS_DATA_DIR:-$ROOT/data}"
host="${RECTLENS_HOST:-127.0.0.1}"
port="${RECTLENS_PORT:-8000}"
api="$(local_url "$host" "$port")"
ui="http://localhost:5173"
level="$(tr '[:upper:]' '[:lower:]' <<<"${RECTLENS_LOG_LEVEL:-ERROR}")"

step "dependencies"
quietly uv_backend sync --locked
quietly pnpm_frontend install --frozen-lockfile
info "backend and frontend up to date"

step "API (reloads on save)"
start_server "$api/api/v1/health" bash -c 'cd "$BACKEND" && exec .venv/bin/uvicorn rectlens.api.app:create_app \
  --factory --reload --host "$0" --port "$1" --log-level "$2"' "$host" "$port" "$level"

step "web UI (hot reload)"
export RECTLENS_API_URL="$api"
start_server "$ui" bash -c 'cd "$FRONTEND" && exec node_modules/.bin/vite --port 5173 --strictPort --clearScreen false --logLevel warn'
ready \
  "Web UI|$ui" \
  "API|$api" \
  "Swagger|$api/docs" \
  "Logs|${RECTLENS_LOG_LEVEL:-ERROR} (Settings in the UI, or RECTLENS_LOG_LEVEL)"
keep_running
