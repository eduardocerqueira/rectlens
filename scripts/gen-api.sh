#!/usr/bin/env bash
# Generate frontend/src/api/schema.d.ts from the FastAPI OpenAPI schema.
#   scripts/gen-api.sh          regenerate
#   scripts/gen-api.sh --check  fail if the committed file is stale (used by lint.sh)
source "$(dirname "$0")/lib.sh"
require uv pnpm

out="$ROOT/frontend/src/api/schema.d.ts"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

uv_backend run --locked python -c \
  "import json; from rectlens.api.app import create_app; print(json.dumps(create_app().openapi()))" \
  >"$tmp/openapi.json"
(cd "$ROOT/frontend" && pnpm exec openapi-typescript "$tmp/openapi.json" --default-non-nullable false -o "$tmp/schema.d.ts" >/dev/null)

if [[ "${1:-}" == "--check" ]]; then
  diff -q "$tmp/schema.d.ts" "$out" >/dev/null || {
    echo "frontend/src/api/schema.d.ts is stale: run scripts/gen-api.sh" >&2
    exit 1
  }
else
  mkdir -p "$(dirname "$out")"
  cp "$tmp/schema.d.ts" "$out"
  echo "wrote $out"
fi
