# Development

## Why Nix

Development, CI and the container all use the same toolchain: the same Python, uv, Node, pnpm and Docker CLI. That keeps the environment consistent from a laptop to CI to production and avoids *"it works on my machine"*. The shell comes from [nix-devshells](https://github.com/eduardocerqueira/nix-devshells) (`app` shell), and this repo's `flake.lock` pins it.

## Enter the dev shell

**Option A: from this repo (pinned by `flake.lock`, the same shell CI uses).** From the repo root, run:

```sh
nix develop
```

**Option B: the nix-devshells shortcut, for a local checkout of nix-devshells.**

```sh
source ~/git/eduardo/nix-devshells/nix-shortcut.sh
nix-app
```

Either one gives you Python 3.13, uv, Node 24, pnpm, Docker CLI, git and gh.

## Use the engine from Python

The algorithms are a plain Python package, `rectlens.core`, with no dependencies, so they also run without the API. After `./scripts/setup.sh`, start Python in the backend's environment:

```sh
cd backend
uv run python
```

Then:

```python
>>> from rectlens.core import Rectangle, analyze
>>> a = Rectangle(0, 0, 10, 10)   # x, y, width, height; (x, y) is the bottom-left corner
>>> b = Rectangle(5, 0, 10, 10)
>>> result = analyze(a, b)
>>> [r.value for r in result.relations]
['intersection', 'adjacency']
>>> [(p.x, p.y) for p in result.intersection.points]
[(5, 0), (5, 10), (10, 0), (10, 10)]
>>> result.adjacency.kind.value
'partial'
```

`analyze_scene([...])` classifies every pair of a list of rectangles, and `intersection`, `containment` and `adjacency` run one algorithm each. The definitions are in [algorithms](algorithms.md).

## Scripts

Everything runs through [`scripts/`](../scripts). CI calls the same scripts, so a green `./scripts/ci.sh` locally means a green gate.

Each script prints a banner and short `==>` steps, and ends with `✓ done`, `✗ failed` or `■ stopped`. The server scripts (`run.sh`, `dev.sh`, `docker-run.sh`) wait until the app answers, print its URLs, and stop everything on one Ctrl+C. Set `NO_COLOR=1` for plain output.

| Script | What it does |
|---|---|
| `scripts/setup.sh` | Installs the locked dependencies (`uv sync --locked`, `pnpm install --frozen-lockfile`) |
| `scripts/lint.sh` | Backend: ruff format/check and `mypy --strict`. Frontend: checks the API types are current, then prettier, eslint and tsc |
| `scripts/test.sh` | Runs pytest with coverage (gate: 90%) and vitest; extra args go to pytest |
| `scripts/build.sh` | Builds the UI (`frontend/dist`) and the Python wheel (`dist/`) |
| `scripts/run.sh` | Builds the UI if needed and serves UI + API at http://127.0.0.1:8000 |
| `scripts/dev.sh` | Runs the API with reload (:8000) and Vite with HMR (:5173) |
| `scripts/docker-build.sh` / `docker-run.sh` | Builds and runs the container image ([container.md](container.md)) |
| `scripts/docker-smoke.sh` | Builds, runs and smoke-tests the image, as the CI `container` job does |
| `scripts/gen-api.sh` | Regenerates `frontend/src/api/schema.d.ts` from the OpenAPI schema |
| `scripts/ci.sh` | Runs setup, lint, test and build: what CI runs |
| `scripts/demo.sh` | Records the UI demos into `docs/demos/` (run in `nix develop .#demo`, which adds ffmpeg) |

Examples:

```sh
./scripts/ci.sh                    # before opening a PR
./scripts/test.sh -k adjacency     # run a subset of tests
RECTLENS_LOG_LEVEL=INFO ./scripts/dev.sh
```

## CI gate

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on every pull request and on every push to `main`. Each job installs Nix, enters the same pinned dev shell (`nix develop`) and calls the scripts above:

| Job (required check) | Runs |
|---|---|
| `lint` | `scripts/setup.sh` then `scripts/lint.sh` |
| `test` | `scripts/setup.sh` then `scripts/test.sh` (also uploads `coverage.xml`) |
| `container` | `scripts/docker-smoke.sh` |

A repository ruleset on `main` blocks direct pushes, force-pushes and deletion, and it only allows merges through a pull request whose `lint`, `test` and `container` checks are green.

## Configuration

Settings come from `RECTLENS_*` environment variables, or from a `.env` file in `backend/`.

| Variable | Default | Meaning |
|---|---|---|
| `RECTLENS_HOST` | `127.0.0.1` | Bind address |
| `RECTLENS_PORT` | `8000` | Port |
| `RECTLENS_LOG_LEVEL` | `ERROR` | `DEBUG`, `INFO`, `WARNING`, `ERROR` or `CRITICAL` |
| `RECTLENS_MAX_SCENE_RECTANGLES` | `500` | Upper bound for scene analysis |
| `RECTLENS_PUBLIC_URL` | `http://127.0.0.1:8000` | URL advertised in the A2A agent card |
| `RECTLENS_STATIC_DIR` | `frontend/dist` | Built UI served at `/` |
| `RECTLENS_DATA_DIR` | unset (in memory) | Folder for the monitoring database; the scripts use `./data` |
| `RECTLENS_MONITORING_ENABLED` | `true` | Record API calls, analyses, agent calls and logs, see [monitoring](monitoring.md) |
| `RECTLENS_LLM_*` | unset | Optional server-side LLM for advanced mode, see [modes](modes.md) |
| `RECTLENS_WEB_ANALYTICS_TOKEN` | unset | Cloudflare Web Analytics site token. When set, the UI page loads Cloudflare's beacon; see [deploy](deploy.md#usage-and-alerts) |

## Layout

```
VERSION                  single source of the app version
flake.nix                dev shell (re-exports nix-devshells#app)
backend/                 Python package `rectlens`, managed by uv
  src/rectlens/core      geometry + algorithms (dependency-free)
  src/rectlens/services  use cases shared by REST, MCP and A2A
  src/rectlens/api       FastAPI app (Swagger at /docs)
  src/rectlens/agents    MCP server and A2A agent
  src/rectlens/cli       `rectlens` command line
  tests/                 pytest suites
frontend/                web UI (Vite + React + shadcn + React Flow), managed by pnpm
examples/                MCP and A2A client examples
.claude/skills/rectlens  Claude skill; .mcp.json registers the MCP server
scripts/                 build / lint / test / run entry points
docs/                    documentation by subject
```

## Versioning

The version lives in [`VERSION`](../VERSION), currently `0.10.0-alpha`. The Python package reads it at build time, and the API reports it at `/api/v1/health` and in Swagger.

## Dependencies

| Part | Declared in | Locked in | Add with |
|---|---|---|---|
| Backend (FastAPI, pydantic, uvicorn, Typer, httpx2, rich, mcp, a2a-sdk, pydantic-ai) | `backend/pyproject.toml` | `backend/uv.lock` | `uv add <pkg>` in `backend/` |
| Frontend (React, React Flow, TanStack Query, shadcn/ui, Tailwind) | `frontend/package.json` | `frontend/pnpm-lock.yaml` | `pnpm add <pkg>` in `frontend/` |

Change an API schema, and you need to run `./scripts/gen-api.sh` and commit the regenerated types.
