# shellcheck shell=bash
# Shared helpers for scripts/*.sh (source, do not execute).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
export ROOT BACKEND FRONTEND

# A virtualenv activated elsewhere would make uv ignore backend/.venv.
unset VIRTUAL_ENV

step() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }

require() {
  for cmd in "$@"; do
    command -v "$cmd" >/dev/null 2>&1 || {
      echo "missing '$cmd' — enter the dev shell first: nix develop (see docs/development.md)" >&2
      exit 1
    }
  done
}

uv_backend() { (cd "$BACKEND" && uv "$@"); }
pnpm_frontend() { (cd "$FRONTEND" && pnpm "$@"); }
