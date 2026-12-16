#!/usr/bin/env bash
# Static checks: formatting, lint and types. Same command locally and in CI.
source "$(dirname "$0")/lib.sh"
require uv pnpm

step "backend: ruff format --check"
uv_backend run --locked ruff format --check . ../examples
step "backend: ruff check"
uv_backend run --locked ruff check . ../examples
step "backend: mypy (strict)"
uv_backend run --locked mypy src tests

step "frontend: API types up to date"
"$ROOT/scripts/gen-api.sh" --check
step "frontend: prettier --check"
pnpm_frontend run format:check
step "frontend: eslint"
pnpm_frontend run lint
step "frontend: tsc"
pnpm_frontend run typecheck
