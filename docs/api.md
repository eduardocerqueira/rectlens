# API

The FastAPI backend is the single source of truth: the UI, CLI, MCP and A2A all call it. The interactive docs are at **`/docs`** (Swagger UI) and `/redoc`; the schema is at `/openapi.json`.

Base path: `/api/v1`

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/analyze` | Classify one pair `{a, b}` |
| `POST` | `/analyze/scene` | Classify every pair among `{rectangles: [...]}` |
| `POST` | `/rectangles/generate` | Generate `count` rectangles for a scenario |
| `GET` | `/advanced/vendors` | LLM vendors, default models, suggestions |
| `POST` | `/advanced/vision` | LLM classifies a canvas image; the engine grades it ([modes](modes.md)) |
| `POST` | `/advanced/chat` | Natural-language request → answer + canvas actions ([modes](modes.md)) |
| `GET` | `/monitoring/summary`, `/monitoring/{requests,analyses,agents,logs}` | Recorded activity and totals ([monitoring](monitoring.md)) |
| `GET` | `/monitoring/export/{table}.csv` | CSV export of one table |
| `DELETE` | `/monitoring/data` | Clear the recorded data |
| `GET` | `/health` | Liveness and version |
| `GET` | `/info` | Version, modes, limits, links |
| `GET` `PUT` | `/settings/log-level` | Read or change the log level at runtime |

## Rectangles

`{"id": "R1", "x": 0, "y": 0, "width": 20, "height": 20}`

`(x, y)` is the bottom-left corner and `y` grows upwards, as in mathematics. `width` and `height` must be > 0. `id` is optional; in a scene, rectangles without one are labelled `R1`, `R2`… by position.

## Pair analysis

```sh
curl -s localhost:8000/api/v1/analyze -H 'content-type: application/json' -d '{
  "a": {"id": "A", "x": 0, "y": 0, "width": 14, "height": 10},
  "b": {"id": "B", "x": 0, "y": 3, "width": 4,  "height": 4}
}'
```

```jsonc
{
  "relations": ["containment", "adjacency"],                 // multi-label
  "intersection": {"intersects": false, "points": []},
  "containment": {"contains": true, "container": "a"},
  "adjacency": {
    "adjacent": true, "kind": "sub-line",
    "shared": [{"side_a": "left", "side_b": "left", "kind": "sub-line",
                "segment": {"start": {"x": 0, "y": 3}, "end": {"x": 0, "y": 7}}}]
  },
  "boundary_points": [{"x": 0, "y": 3}, {"x": 0, "y": 7}]
  // plus "a" and "b" echoed back
}
```

## Scene analysis

`POST /analyze/scene` with `{"rectangles": [...]}`. It returns:

- `pairs`: every pair (n·(n−1)/2), each with the pair analysis above;
- `summaries`: for each rectangle, `contains`, `contained_by`, `intersects`, `adjacent_to` and `identical_to`;
- `totals`: the number of pairs per relation.

The scene size is capped by `RECTLENS_MAX_SCENE_RECTANGLES` (default 500).

## Generate

`POST /rectangles/generate` takes `{"count": 5, "scenario": "mixed", "seed": 42}`. The scenarios are `random`, `containment`, `intersection`, `adjacency` and `mixed`. Coordinates snap to `grid` (default 10) inside a `width` × `height` canvas (default 1200 × 800). Pass a `seed` to get reproducible output.

## Errors

Every error has the same shape:

```json
{"code": "invalid_input", "message": "a scene accepts at most 500 rectangles", "details": null}
```

| Code | HTTP | When |
|---|---|---|
| `validation_error` | 422 | The request body fails schema validation (`details` lists the fields) |
| `invalid_input` | 422 | A domain rule fails (duplicate ids, scene too large) |
| `http_error` | 4xx | Unknown route, method not allowed… |
| `internal_error` | 500 | Unexpected; logged with its traceback |

## Logging and tracing

- The log level defaults to `ERROR`. Change it with `RECTLENS_LOG_LEVEL` at startup, or at runtime with `PUT /api/v1/settings/log-level {"level": "INFO"}`.
- The log level sets what the API prints. [Monitoring](monitoring.md) keeps INFO and above in its Logs tab, whatever the level.
- At `INFO`, every request is logged with its method, path, status, duration, client and request id.
- Clients identify themselves with the `X-RectLens-Client` header (`ui`, `cli`, `mcp`, `a2a`…).
- `X-Request-ID` is echoed back, or generated when the client doesn't send one.
