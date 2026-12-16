# CLI

`rectlens` is a thin client of the API: every command except `serve` and `version` calls it. It is installed with the backend package, in `backend/.venv`. Run it from `backend/` with `uv run rectlens …`, as in the examples below. With that virtualenv activated (`source backend/.venv/bin/activate`), plain `rectlens …` works too. In a pipe, each side needs its own `uv run`.

```sh
uv run rectlens serve &                     # start the API (or point --api-url at a running one)
uv run rectlens analyze 0,0,14,10 12,4,7,2  # → intersection, points (14, 4) (14, 6)
```

## Global options

| Option | Env | Default |
|---|---|---|
| `--api-url` | `RECTLENS_API_URL` | `http://127.0.0.1:8000` |
| `--json` | | off; prints the raw API response instead of tables |

## Commands

| Command | What it does |
|---|---|
| `analyze A B` | Classifies a pair. Rectangles are written as `[id=]x,y,width,height` |
| `scene FILE` | Classifies every pair in a JSON file: a list, or `{"rectangles": [...]}`. Use `-` for stdin |
| `generate -n 5 -s mixed [--seed N] [--analyze]` | Generates a scene. It prints JSON, or analyzes the scene directly with `--analyze` |
| `info` | Shows the API version, modes and limits |
| `log-level [LEVEL]` | Reads or changes the API log level at runtime |
| `serve` | Runs the API server |
| `version` | Prints the CLI version |

## Examples

```sh
# Named rectangles, JSON output
uv run rectlens --json analyze big=0,0,14,10 small=0,3,4,4

# Generate a mixed scene and classify every pair
uv run rectlens generate -n 6 -s mixed --seed 4 | uv run rectlens scene -

# Turn on request logging while debugging
uv run rectlens log-level info
```

## Exit codes

`0` means success. `1` means the API returned an error, and the message is printed. `2` means a bad argument or an unreachable API.
