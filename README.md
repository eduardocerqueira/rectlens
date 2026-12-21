# rectlens

**Spatial relationship analysis for axis-aligned rectangles: intersection, containment and adjacency.**

[![CI](https://github.com/eduardocerqueira/rectlens/actions/workflows/ci.yml/badge.svg)](https://github.com/eduardocerqueira/rectlens/actions/workflows/ci.yml) `v0.10.0-alpha`

**Try it live:** https://rectlens.eduardocerqueira.com (Swagger at [/docs](https://rectlens.eduardocerqueira.com/docs)). It is a temporary deployment for review; see [docs/deploy.md](docs/deploy.md).

rectlens classifies how rectangles relate to each other. The labels are **intersection** (with the crossing points), **containment**, and **adjacency** (proper, sub-line or partial), and a pair can carry several at once. Given a whole scene, it classifies every pair.

You can use it from a **web canvas**, the **CLI**, the **REST API**, or by agents over **MCP** and **A2A**. All of them go through the same API. An optional **advanced mode** adds an LLM: Claude, OpenAI, Gemini or any OpenAI-compatible model, with your own key. It classifies a picture of the canvas, the engine grades it, and a chat edits the canvas.

![rectlens: dragging a rectangle around another reclassifies the pair live, then the monitoring dashboard](docs/demos/rectlens.gif)

## Quick start

```sh
nix develop            # reproducible toolchain (see docs/development.md)
./scripts/setup.sh     # install dependencies
./scripts/run.sh       # UI + API on http://127.0.0.1:8000, Swagger at /docs
```

Or with a container: `./scripts/docker-build.sh && ./scripts/docker-run.sh` (see [docs/container.md](docs/container.md)).

```sh
curl -s localhost:8000/api/v1/analyze -H 'content-type: application/json' -d '{
  "a": {"x": 0,  "y": 0, "width": 14, "height": 10},
  "b": {"x": 12, "y": 4, "width": 7,  "height": 2}
}'
# → relations: ["intersection"], points: (14,4), (14,6)
```

```sh
cd backend && uv run rectlens generate -n 6 -s mixed | uv run rectlens scene -
```

Or call the engine from Python (`cd backend && uv run python`; more in [development](docs/development.md#use-the-engine-from-python)):

```python
from rectlens.core import Rectangle, analyze

a = Rectangle(0, 0, 10, 10)
b = Rectangle(5, 0, 10, 10)
analyze(a, b)  # relations: intersection + adjacency (partial), points: (5,0) (5,10) (10,0) (10,10)
```

## Documentation

| Topic | |
|---|---|
| [Algorithms](docs/algorithms.md) | Definitions, edge cases and complexity |
| [Modes](docs/modes.md) | Basic (engine) and advanced (LLM vision check and chat, bring your own key) |
| [Web UI](docs/ui.md) | Canvas: draw, generate, auto-analyze every pair |
| [CLI](docs/cli.md) | `rectlens analyze`, `scene`, `generate`… |
| [Agents](docs/agents.md) | MCP server, A2A agent, Claude skill |
| [Monitoring](docs/monitoring.md) | API calls, analyses, MCP/A2A/LLM calls and logs, with charts and CSV export |
| [API](docs/api.md) | Endpoints, payloads, errors, logging (Swagger at `/docs`) |
| [Container](docs/container.md) | Docker image, build and run scripts |
| [Deployment](docs/deploy.md) | The public Cloud Run instance: settings, redeploy, shutdown |
| [Development](docs/development.md) | Nix dev shell, scripts, configuration |
| [Contributing](docs/contributing.md) | Fork, PR and CI-gate policy |
| [Demos](docs/demos/README.md) | Recorded walkthroughs of the canvas and monitoring |
| [Expansions](docs/expansions.md) | Everything built beyond the exercise, and why |

## Repository

`backend/` contains the Python package (core algorithms + FastAPI + CLI), `frontend/` the web UI, `scripts/` holds every build, lint, test and run command, and `docs/` holds the documentation by subject.
