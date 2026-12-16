#!/usr/bin/env bash
# Record the UI demos into docs/demos/*.gif against a fresh API.
# Run inside `nix develop .#demo`, which adds ffmpeg to the usual shell.
#   DEMOS=advanced,drag   record only these (default: all but advanced)
#   ANTHROPIC_API_KEY     enables the advanced (vision + chat) demo; the demo API
#                         gets it as its server-side key, so it never reaches the
#                         browser, the video or the logs
source "$(dirname "$0")/lib.sh"
require uv pnpm curl ffmpeg

PORT="${DEMO_PORT:-8790}"
URL="http://127.0.0.1:$PORT"
WORK="$(mktemp -d)"
on_exit 'rm -rf "$WORK"'

if [[ -n "${ANTHROPIC_API_KEY:-}" ]]; then
  export DEMO_ADVANCED=1
elif [[ ",${DEMOS:-}," == *,advanced,* ]]; then
  fail "the advanced demo needs ANTHROPIC_API_KEY"
else
  info "no ANTHROPIC_API_KEY: skipping the advanced (vision + chat) demo"
fi

step "build UI and API, install the Playwright browser"
uv_backend sync --locked
pnpm_frontend run build
pnpm_frontend exec playwright install chromium

step "API on :$PORT with empty monitoring data"
api() {
  [[ -n "${ANTHROPIC_API_KEY:-}" ]] && export RECTLENS_LLM_API_KEY="$ANTHROPIC_API_KEY"
  RECTLENS_PORT="$PORT" RECTLENS_DATA_DIR="$WORK/data" RECTLENS_LOG_LEVEL=INFO \
    exec "$BACKEND/.venv/bin/rectlens-api" >"$WORK/api.log" 2>&1
}
start_server "$URL/api/v1/health" api

step "traffic from the CLI, MCP and A2A, for the monitoring demo"
export RECTLENS_API_URL="$URL"
uv_backend run --locked rectlens analyze 0,0,10,10 2,2,4,4 >/dev/null
uv_backend run --locked rectlens analyze 0,0,10,10 10,2,5,5 >/dev/null
uv_backend run --locked rectlens generate --count 6 >/dev/null
mcp() {
  curl -fs "$URL/mcp" -H 'content-type: application/json' \
    -H 'accept: application/json, text/event-stream' -d "$1" >/dev/null
}
mcp '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"demo","version":"0"}}}'
mcp '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"analyze_scene","arguments":{"rectangles":[{"x":0,"y":0,"width":14,"height":10},{"x":12,"y":4,"width":7,"height":2}]}}}'
mcp '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"generate_rectangles","arguments":{"count":5}}}'
curl -fs "$URL/a2a" -H 'content-type: application/json' -H 'A2A-Version: 1.0' \
  -d '{"jsonrpc":"2.0","id":"1","method":"SendMessage","params":{"message":{"messageId":"m1","role":"ROLE_USER","parts":[{"text":"A=0,0,20,20 B=0,5,5,5 C=18,8,6,4"}]}}}' >/dev/null

step "record"
(cd "$FRONTEND" && DEMO_URL="$URL" node demo/record.ts "$WORK/video")

step "convert to GIF"
mkdir -p "$ROOT/docs/demos"
for video in "$WORK"/video/*.webm; do
  gif="$ROOT/docs/demos/$(basename "${video%.webm}").gif"
  # Long LLM waits are cut out: <name>.cuts.json lists [start, end] seconds.
  cut=""
  if [[ -f "${video%.webm}.cuts.json" ]]; then
    cut="$(node -e 'const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
      process.stdout.write("select=\x27not(" + c.map(([a, b]) => `between(t,${a.toFixed(2)},${b.toFixed(2)})`).join("+") + ")\x27,setpts=N/10/TB,")' "${video%.webm}.cuts.json")"
  fi
  ffmpeg -loglevel error -y -i "$video" -vf \
    "fps=10,${cut}scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" \
    "$gif"
  echo "$(du -h "$gif" | cut -f1)  ${gif#"$ROOT"/}"
done

[[ -f "$WORK/video/drag.webm" || -f "$WORK/video/monitoring.webm" ]] || exit 0
step "README hero: drag + monitoring"
ffmpeg -loglevel error -y -i "$ROOT/docs/demos/drag.gif" -i "$ROOT/docs/demos/monitoring.gif" -filter_complex \
  "[0:v][1:v]concat=n=2:v=1[v];[v]split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" \
  "$ROOT/docs/demos/rectlens.gif"
echo "$(du -h "$ROOT/docs/demos/rectlens.gif" | cut -f1)  docs/demos/rectlens.gif"
