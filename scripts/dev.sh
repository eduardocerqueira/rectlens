#!/usr/bin/env bash
# Development mode: API with auto-reload (:8000) + Vite dev server with HMR (:5173).
source "$(dirname "$0")/lib.sh"
require uv pnpm

# Monitoring data survives restarts (unset = in memory).
export RECTLENS_DATA_DIR="${RECTLENS_DATA_DIR:-$ROOT/data}"

port="${RECTLENS_PORT:-8000}"
uv_backend run --locked uvicorn rectlens.api.app:create_app --factory --reload \
  --host "${RECTLENS_HOST:-127.0.0.1}" --port "$port" &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null' EXIT

RECTLENS_API_URL="http://127.0.0.1:$port" pnpm_frontend run dev
