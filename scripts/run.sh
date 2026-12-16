#!/usr/bin/env bash
# Build the UI if needed and run the app: UI at http://127.0.0.1:8000, Swagger at /docs.
# Configure with RECTLENS_HOST, RECTLENS_PORT, RECTLENS_LOG_LEVEL.
source "$(dirname "$0")/lib.sh"
require uv pnpm

# Monitoring data survives restarts (unset = in memory).
export RECTLENS_DATA_DIR="${RECTLENS_DATA_DIR:-$ROOT/data}"

if [[ ! -f "$FRONTEND/dist/index.html" ]]; then
  step "frontend: vite build (first run)"
  pnpm_frontend run build
fi
uv_backend run --locked rectlens-api
