#!/usr/bin/env bash
# Build the container image: rectlens:<VERSION> and rectlens:latest.
source "$(dirname "$0")/lib.sh"
require docker

version="$(tr -d '[:space:]' <"$ROOT/VERSION")"
image="${RECTLENS_IMAGE:-rectlens}"
step "docker build $image:$version"
docker build --tag "$image:$version" --tag "$image:latest" "$ROOT" "$@"
