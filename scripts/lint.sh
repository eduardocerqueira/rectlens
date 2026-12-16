#!/usr/bin/env bash
# Static checks: formatting, lint and types. Same command locally and in CI.
source "$(dirname "$0")/lib.sh"
require uv

step "backend: ruff format --check"
uv_backend run --locked ruff format --check .
step "backend: ruff check"
uv_backend run --locked ruff check .
step "backend: mypy (strict)"
uv_backend run --locked mypy src tests
