#!/usr/bin/env bash
# Run the container: UI + API on http://127.0.0.1:${RECTLENS_PORT:-8000}.
# Data (monitoring DB) persists in the `rectlens-data` volume.
source "$(dirname "$0")/lib.sh"
require docker

port="${RECTLENS_PORT:-8000}"
docker run --rm --name rectlens \
  --publish "$port:8000" \
  --volume rectlens-data:/data \
  --env RECTLENS_LOG_LEVEL="${RECTLENS_LOG_LEVEL:-ERROR}" \
  "${RECTLENS_IMAGE:-rectlens}:latest" "$@"
