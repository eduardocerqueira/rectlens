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

## Scripts

Everything runs through [`scripts/`](../scripts). CI calls the same scripts, so a green `./scripts/ci.sh` locally means a green gate.

| Script | What it does |
|---|---|
| `scripts/setup.sh` | Installs the locked dependencies (`uv sync --locked`) |
| `scripts/lint.sh` | Runs `ruff format --check`, `ruff check` and `mypy --strict` |
| `scripts/test.sh` | Runs pytest with coverage (gate: 90%); extra args go to pytest |
| `scripts/run.sh` | Runs the API at http://127.0.0.1:8000 |
| `scripts/dev.sh` | Runs the API with auto-reload |
| `scripts/ci.sh` | Runs setup, then lint, then test: exactly what CI runs |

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

A repository ruleset on `main` blocks direct pushes, force-pushes and deletion, and it only allows merges through a pull request whose `lint` and `test` checks are green.

## Configuration

Settings come from `RECTLENS_*` environment variables, or from a `.env` file in `backend/`.

| Variable | Default | Meaning |
|---|---|---|
| `RECTLENS_HOST` | `127.0.0.1` | Bind address |
| `RECTLENS_PORT` | `8000` | Port |
| `RECTLENS_LOG_LEVEL` | `ERROR` | `DEBUG`, `INFO`, `WARNING`, `ERROR` or `CRITICAL` |
| `RECTLENS_MAX_SCENE_RECTANGLES` | `500` | Upper bound for scene analysis |

## Layout

```
VERSION              single source of the app version
flake.nix            dev shell (re-exports nix-devshells#app)
backend/             Python package `rectlens`, managed by uv
  src/rectlens/core  geometry + algorithms (dependency-free)
  src/rectlens/api   FastAPI app (Swagger at /docs)
  tests/             pytest suites
scripts/             build / lint / test / run entry points
docs/                documentation by subject
```

## Versioning

The version lives in [`VERSION`](../VERSION), currently `0.10.0-alpha`. The Python package reads it at build time, and the API reports it at `/api/v1/health` and in Swagger.

## Dependencies

All backend dependencies are declared in [`backend/pyproject.toml`](../backend/pyproject.toml) and locked in `backend/uv.lock`. To add one, run `uv add <pkg>` (or `uv add --dev <pkg>`) inside `backend/`.
