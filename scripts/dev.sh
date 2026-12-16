#!/usr/bin/env bash
# Run the API with auto-reload for development.
source "$(dirname "$0")/lib.sh"
require uv

uv_backend run --locked uvicorn rectlens.api.app:create_app --factory --reload \
  --host "${RECTLENS_HOST:-127.0.0.1}" --port "${RECTLENS_PORT:-8000}"
