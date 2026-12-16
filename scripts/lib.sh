# shellcheck shell=bash
# Shared helpers for scripts/*.sh (source, do not execute).
#
# Every script gets: a banner (once, even when scripts call each other), short step lines,
# and a closing line with the result and the elapsed time. Server scripts use
# start_server / ready / keep_running, which stop everything cleanly on one Ctrl+C.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
VERSION="$(tr -d '[:space:]' <"$ROOT/VERSION")"
export ROOT BACKEND FRONTEND VERSION

# A virtualenv activated elsewhere would make uv ignore backend/.venv.
unset VIRTUAL_ENV

SCRIPT="$(basename "$0")"

if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
  _blue=$'\033[1;34m' _green=$'\033[1;32m' _red=$'\033[1;31m' _dim=$'\033[2m' _bold=$'\033[1m' _off=$'\033[0m'
else
  _blue='' _green='' _red='' _dim='' _bold='' _off=''
fi

step() { printf '\n%s==> %s%s\n' "$_blue" "$*" "$_off"; }
info() { printf '%s    %s%s\n' "$_dim" "$*" "$_off"; }
fail() {
  printf '%s✗ %s%s\n' "$_red" "$*" "$_off" >&2
  exit 1
}

require() {
  for cmd in "$@"; do
    command -v "$cmd" >/dev/null 2>&1 || fail "missing '$cmd': enter the dev shell first with 'nix develop' (see docs/development.md)"
  done
}

# quietly CMD...: run CMD and show its output only if it fails.
quietly() {
  local log code=0
  log="$(mktemp)"
  "$@" >"$log" 2>&1 || code=$?
  ((code == 0)) || cat "$log" >&2
  rm -f "$log"
  return "$code"
}

# The URL to reach a server bound to HOST (0.0.0.0 and :: listen everywhere).
local_url() {
  local host=$1 port=$2
  [[ "$host" == "0.0.0.0" || "$host" == "::" ]] && host=127.0.0.1
  printf 'http://%s:%s' "$host" "$port"
}

uv_backend() { (cd "$BACKEND" && uv "$@"); }
pnpm_frontend() { (cd "$FRONTEND" && pnpm "$@"); }

# ---------------------------------------------------------------------------- banner

banner() {
  # The script's purpose is its second line (the comment under the shebang).
  local purpose
  purpose="$(sed -n '2s/^# *//p' "$0")"
  printf '%s' "$_blue"
  cat <<'EOF'
 ____   _____   ____  _____  _      _____  _   _  ____
|  _ \ | ____| / ___||_   _|| |    | ____|| \ | |/ ___|
| |_) ||  _|  | |      | |  | |    |  _|  |  \| |\___ \
|  _ < | |___ | |___   | |  | |___ | |___ | |\  | ___) |
|_| \_\|_____| \____|  |_|  |_____||_____||_| \_||____/
EOF
  printf '%s%s v%s%s · %s%s\n' "$_off" "$_bold" "$VERSION" "$_off" "$SCRIPT" "${purpose:+: $purpose}"
}

if [[ -z "${RECTLENS_BANNER_SHOWN:-}" ]]; then
  banner
  export RECTLENS_BANNER_SHOWN=1
fi

# ---------------------------------------------------------------------------- exit

_cleanups=()
# on_exit CMD: run CMD when the script ends, however it ends.
on_exit() { _cleanups+=("$1"); }

_finish() {
  local code=$? cmd
  trap - EXIT INT TERM
  for cmd in ${_cleanups[@]+"${_cleanups[@]}"}; do eval "$cmd" || true; done
  if ((code == 0)); then
    printf '\n%s✓ %s done in %ss%s\n' "$_green" "$SCRIPT" "$SECONDS" "$_off"
  elif ((code == 130 || code == 143)); then
    printf '\n%s■ %s stopped%s\n' "$_bold" "$SCRIPT" "$_off"
  else
    printf '\n%s✗ %s failed (exit %s) after %ss%s\n' "$_red" "$SCRIPT" "$code" "$SECONDS" "$_off" >&2
  fi
  exit "$code"
}
trap _finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# ---------------------------------------------------------------------------- servers

_servers=()

# start_server HEALTH_URL CMD...: start CMD in the background and wait until HEALTH_URL
# answers. Fails if something else already answers there or the server exits early.
start_server() {
  local url=$1 pid
  shift
  require curl
  ! curl -fs -o /dev/null --max-time 2 "$url" || fail "something is already running at $url (stop it or set RECTLENS_PORT)"
  "$@" &
  pid=$!
  _servers+=("$pid")
  for _ in $(seq 150); do
    curl -fs -o /dev/null --max-time 2 "$url" && return 0
    kill -0 "$pid" 2>/dev/null || fail "the server exited during startup (see its output above)"
    sleep 0.2
  done
  fail "no answer from $url after 30s"
}

_stop_servers() {
  local pid
  for pid in ${_servers[@]+"${_servers[@]}"}; do kill -TERM "$pid" 2>/dev/null || true; done
  for _ in $(seq 50); do
    for pid in ${_servers[@]+"${_servers[@]}"}; do
      kill -0 "$pid" 2>/dev/null && { sleep 0.1; continue 2; }
    done
    return 0
  done
  for pid in ${_servers[@]+"${_servers[@]}"}; do kill -KILL "$pid" 2>/dev/null || true; done
}
on_exit _stop_servers

# ready LINES...: print the "ready" box; each line is "Label|value".
ready() {
  local line
  printf '\n%s✓ rectlens is ready%s\n' "$_green" "$_off"
  for line in "$@"; do printf '  %-10s %s\n' "${line%%|*}" "${line#*|}"; done
  printf '%s  Ctrl+C to stop%s\n\n' "$_dim" "$_off"
}

# keep_running: wait until Ctrl+C, or until a server exits on its own.
keep_running() {
  local pid
  while true; do
    for pid in "${_servers[@]}"; do
      kill -0 "$pid" 2>/dev/null || fail "a server stopped unexpectedly (see its output above)"
    done
    sleep 1
  done
}
