#!/usr/bin/env bash
# Run the app: web UI, API, Swagger, MCP and A2A on one port.
# Configure with RECTLENS_HOST, RECTLENS_PORT and RECTLENS_LOG_LEVEL.
source "$(dirname "$0")/lib.sh"
require uv pnpm curl

# Monitoring data survives restarts (unset = in memory).
export RECTLENS_DATA_DIR="${RECTLENS_DATA_DIR:-$ROOT/data}"
url="$(local_url "${RECTLENS_HOST:-127.0.0.1}" "${RECTLENS_PORT:-8000}")"

step "dependencies"
quietly uv_backend sync --locked
[[ -d "$FRONTEND/node_modules" ]] || quietly pnpm_frontend install --frozen-lockfile
info "backend and frontend up to date"

step "web UI"
dist="$FRONTEND/dist/index.html"
if [[ ! -f "$dist" || -n "$(find "$FRONTEND/src" "$FRONTEND/index.html" "$FRONTEND/package.json" -newer "$dist" -print -quit)" ]]; then
  quietly pnpm_frontend run build
  info "built frontend/dist"
else
  info "frontend/dist is current"
fi

step "API"
start_server "$url/api/v1/health" bash -c 'cd "$BACKEND" && exec .venv/bin/rectlens-api'
ready \
  "Web UI|$url" \
  "Swagger|$url/docs" \
  "MCP|$url/mcp" \
  "A2A|$url/.well-known/agent-card.json" \
  "Logs|${RECTLENS_LOG_LEVEL:-ERROR} (Settings in the UI, or RECTLENS_LOG_LEVEL)" \
  "Data|${RECTLENS_DATA_DIR#"$ROOT"/}"
keep_running
