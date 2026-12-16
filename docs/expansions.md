# Expansions

The exercise asks for a rectangle entity, three algorithms (intersection with its points, containment, adjacency: proper, sub-line or partial), documentation, unit tests, a public repo, Linux support and documented dependencies. This page lists everything built beyond that, and why.

## Algorithms

| Expansion | Why | Docs |
|---|---|---|
| Multi-label relations: a pair can be, for example, containment **and** sub-line adjacency | Real layouts combine relations; a single label would lose information | [algorithms](algorithms.md#relations-are-multi-label) |
| `identical` and `separate` labels | Every pair gets at least one classification | [algorithms](algorithms.md#edge-cases) |
| Shared segments for every touching side pair, and corner-touch points | Show *where* rectangles touch, not only *that* they do | [algorithms](algorithms.md#3-adjacency) |
| Scene analysis: every pair among N rectangles, with a per-rectangle summary | Users draw many rectangles; all of them are classified | [algorithms](algorithms.md#scenes-classifying-every-rectangle) |
| Generators for random, containment, intersection, adjacency and mixed scenes | Examples on demand for the UI, CLI, agents and tests | [api](api.md) |

## Interfaces

All of these are clients of one FastAPI backend, so every interface returns the same results.

| Expansion | Docs |
|---|---|
| REST API with Swagger, a uniform error model, request ids, and a log level (default `ERROR`) that can be changed at runtime | [api](api.md) |
| CLI (`rectlens analyze`, `scene`, `generate`, …) over the API | [cli](cli.md) |
| Web UI: a React Flow canvas to draw, move and generate rectangles; auto-analysis on every change; relation overlay | [ui](ui.md), [demos](demos/README.md) |
| MCP server, A2A agent and a Claude skill, so other agents can use the engine | [agents](agents.md) |
| Advanced mode: an LLM (Claude, OpenAI, Gemini or OpenAI-compatible, with your own key) classifies a picture of the canvas and the engine grades it; a chat edits the canvas | [modes](modes.md) |
| Monitoring: API calls per client, analyses, MCP/A2A/LLM calls, logs, charts, CSV export | [monitoring](monitoring.md) |

## Engineering

| Expansion | Docs |
|---|---|
| Nix dev shell shared by development, CI and the container, *to keep a consistent environment from development, CI to production and avoid, it works on my machine* | [development](development.md#why-nix) |
| `scripts/` as the single entry point for setup, lint, test, build, run, the container and the demos; CI calls the same scripts | [development](development.md#scripts) |
| CI gate: ruff, mypy strict, pytest with a 90% coverage floor, prettier, eslint, tsc, vitest, a container smoke test | [contributing](contributing.md) |
| A ruleset on `main`: changes only through a PR with green `lint`, `test` and `container` checks; no force-push, no deletion, no bypass | [contributing](contributing.md#rules) |
| Container image: the UI and API in one image, non-root, with a health check and a data volume | [container](container.md) |
| API types for the UI generated from the OpenAPI schema; lint fails if they are stale | [ui](ui.md#api-types) |
| Recorded demos, checked against the engine while recording | [demos](demos/README.md) |
| Delivered as a series of PRs, one feature each, so the history shows how the project was built | [contributing](contributing.md) |
