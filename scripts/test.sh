#!/usr/bin/env bash
# Unit/API tests (with coverage gate) and UI tests. Extra args go to pytest.
source "$(dirname "$0")/lib.sh"
require uv pnpm

step "backend: pytest"
uv_backend run --locked pytest --cov --cov-report=term --cov-report=xml "$@"
step "frontend: vitest"
pnpm_frontend run test
