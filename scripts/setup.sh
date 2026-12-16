#!/usr/bin/env bash
# Install all project dependencies (locked versions).
source "$(dirname "$0")/lib.sh"
require uv pnpm

step "backend: uv sync"
uv_backend sync --locked
step "frontend: pnpm install"
pnpm_frontend install --frozen-lockfile
