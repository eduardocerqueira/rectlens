#!/usr/bin/env bash
# Build the image, start it, wait for health, exercise UI + API, then clean up.
source "$(dirname "$0")/lib.sh"
require docker curl

"$ROOT/scripts/docker-build.sh"

name="rectlens-smoke-$$"
port="${SMOKE_PORT:-18000}"
trap 'docker rm --force "$name" >/dev/null 2>&1 || true' EXIT
docker run --detach --name "$name" --publish "$port:8000" "${RECTLENS_IMAGE:-rectlens}:latest" >/dev/null

step "waiting for health"
for _ in $(seq 1 30); do
  [[ "$(docker inspect --format '{{.State.Health.Status}}' "$name")" == healthy ]] && break
  sleep 1
done
base="http://127.0.0.1:$port"
curl --fail --silent "$base/api/v1/health"
echo

step "analyze a pair"
curl --fail --silent "$base/api/v1/analyze" -H 'content-type: application/json' \
  -d '{"a":{"x":0,"y":0,"width":14,"height":10},"b":{"x":12,"y":4,"width":7,"height":2}}' |
  grep -q '"relations":\["intersection"\]'

step "web UI and Swagger"
curl --fail --silent "$base/" | grep -q '<div id="root">'
curl --fail --silent --output /dev/null "$base/docs"
docker exec "$name" id -un | grep -qx rectlens
echo "container smoke test passed"
