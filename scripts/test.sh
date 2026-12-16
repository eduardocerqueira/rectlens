#!/usr/bin/env bash
# Unit and API tests with coverage gate. Extra args are passed to pytest.
source "$(dirname "$0")/lib.sh"
require uv

step "backend: pytest"
uv_backend run --locked pytest --cov --cov-report=term --cov-report=xml "$@"
