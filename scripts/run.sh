#!/usr/bin/env bash
# Run the API locally (http://127.0.0.1:8000, Swagger at /docs).
# Configure with RECTLENS_HOST, RECTLENS_PORT, RECTLENS_LOG_LEVEL.
source "$(dirname "$0")/lib.sh"
require uv

uv_backend run --locked rectlens-api
