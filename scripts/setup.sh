#!/usr/bin/env bash
# Install all project dependencies (locked versions).
source "$(dirname "$0")/lib.sh"
require uv

step "backend: uv sync"
uv_backend sync --locked
