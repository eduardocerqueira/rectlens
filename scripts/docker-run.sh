#!/usr/bin/env bash
# Run the container image: web UI and API on one port.
# Configure with RECTLENS_PORT and RECTLENS_LOG_LEVEL; data persists in the rectlens-data volume.
source "$(dirname "$0")/lib.sh"
require docker curl

port="${RECTLENS_PORT:-8000}"
url="http://127.0.0.1:$port"
image="${RECTLENS_IMAGE:-rectlens}:latest"

step "container $image"
on_exit 'docker stop rectlens >/dev/null 2>&1'
start_server "$url/api/v1/health" docker run --rm --name rectlens \
  --publish "$port:8000" \
  --volume rectlens-data:/data \
  --env RECTLENS_LOG_LEVEL="${RECTLENS_LOG_LEVEL:-ERROR}" \
  "$image" "$@"
ready \
  "Web UI|$url" \
  "Swagger|$url/docs" \
  "MCP|$url/mcp" \
  "Data|volume rectlens-data"
keep_running
