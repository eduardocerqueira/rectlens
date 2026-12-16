#!/usr/bin/env bash
# Build the web UI (frontend/dist, served by the API at /) and the Python wheel.
source "$(dirname "$0")/lib.sh"
require uv pnpm

step "frontend: vite build"
pnpm_frontend run build
step "backend: uv build"
uv_backend build --wheel --out-dir "$ROOT/dist"
