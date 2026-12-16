# Modes: basic and advanced

| | Basic | Advanced |
|---|---|---|
| Classifies with | The geometry engine (`rectlens.core`) | An LLM, then the engine checks it |
| Needs | Nothing | An LLM vendor, a model and (usually) an API key |
| Deterministic | Yes | No: the engine verdict is the reference |
| UI | Analysis panel | Analysis + **Vision** + **Chat** tabs |

Switch in the UI under **Settings → Mode**. The engine always runs. Advanced mode adds features on top of it and doesn't replace it.

## Vendors

Advanced mode uses [pydantic-ai](https://ai.pydantic.dev), so one code path serves every vendor:

| Vendor | `vendor` value | Default model | Notes |
|---|---|---|---|
| Anthropic | `anthropic` | `claude-opus-5-5` | Runs at `effort: high`. On models that support it, refusals use the server-side fallback. |
| OpenAI | `openai` | none, pick one | Suggestions come from pydantic-ai's list of current models |
| Google | `google` | none, pick one | Gemini API key |
| OpenAI-compatible | `openai-compatible` | none, pick one | Needs `base_url`, e.g. Ollama at `http://localhost:11434/v1`. A key is optional. |

The model must accept images (for the vision check) and tool calls (for chat).

## Vision check

1. The UI renders **every** rectangle into a 1024×768 PNG. It strips the engine's markers (intersection points, shared segments) and the selection highlights, so the picture doesn't give the answer away.
2. `POST /api/v1/advanced/vision` sends the image and the rectangle labels. The model sees the picture, not the coordinates.
3. The model returns every pair with its relations, the adjacency kind and a short reason.
4. The engine classifies the same rectangles. A pair **matches** when the relation sets are equal and, for adjacency, the kind matches too. The **agreement score** is the share of pairs that match.

The panel lists mismatches first, with the model's verdict next to the engine's.

## Chat

`POST /api/v1/advanced/chat` takes a message, the current rectangles and earlier turns. The agent has three tools over the engine:

| Tool | Purpose |
|---|---|
| `current_scene` | The rectangles on the canvas and how every pair is classified |
| `check_scene` | Classify a proposed layout before answering |
| `generate_layout` | A starting layout for a scenario (containment, intersection…) |

It answers with a message and **canvas actions**: `add`, `update`, `delete` or `clear`. The server applies them and returns the resulting rectangles. The UI loads them onto the canvas, and auto-analyze re-classifies the scene.

Examples: *"make 3 rectangles where R1 contains R2 and R3 sits on R1's right side"*, *"move R2 so it only touches R1 at a corner"*, *"explain how R1 and R2 relate"*. The Chat tab lists more of them, grouped as Build, Explain and Change. **New chat** clears the conversation: the history lives only in the browser tab, and the server keeps none.

## API keys

- The key is sent **per request** in the `X-LLM-API-Key` header, never in the body. That way validation errors and request logs can't echo it.
- The server holds it as a `SecretStr` for that one request. It never stores, logs or returns it.
- The browser keeps it in `sessionStorage` (this tab only). With **Remember the key on this device**, it goes in `localStorage` instead.

```sh
curl -s localhost:8000/api/v1/advanced/chat \
  -H 'content-type: application/json' -H "X-LLM-API-Key: $ANTHROPIC_API_KEY" \
  -d '{"llm": {"vendor": "anthropic"}, "message": "draw two rectangles that intersect"}'
```

### Server-side key (optional)

An operator can set a key for the server. Then browser users can leave theirs empty, and A2A text requests reach the LLM:

| Variable | Default | Meaning |
|---|---|---|
| `RECTLENS_LLM_VENDOR` | `anthropic` | Vendor of the server key |
| `RECTLENS_LLM_MODEL` | vendor default | Model |
| `RECTLENS_LLM_API_KEY` | unset | Key, used only for this vendor |
| `RECTLENS_LLM_BASE_URL` | unset | Endpoint for `openai-compatible` |
| `RECTLENS_LLM_ALLOW_CUSTOM_BASE_URL` | `true` | Accept `base_url` from clients |
| `RECTLENS_MAX_VISION_RECTANGLES` | `20` | Upper bound for a vision check |

`/api/v1/info` reports `server_llm: true` when the server can answer without a browser key.

> **Shared deployments:** a client-supplied `base_url` makes the *server* send requests to that URL. Set `RECTLENS_LLM_ALLOW_CUSTOM_BASE_URL=false` unless every client is trusted.

## Errors

Vendor failures map to the uniform error body (`{code, message, details}`):

| Code | Status | Cause |
|---|---|---|
| `llm_api_key_required`, `llm_model_required`, `llm_base_url_required` | 400 | Missing configuration |
| `llm_base_url_forbidden` | 400 | The server does not accept `base_url` |
| `llm_auth_failed` | 400 | The vendor rejected the key |
| `llm_model_not_found`, `llm_request_rejected` | 400 | Unknown model, or the vendor refused the request |
| `llm_rate_limited` | 429 | Rate limit or quota |
| `llm_unreachable`, `llm_error`, `llm_bad_output` | 502 | Network, vendor or output failure |

Each request makes at most 8 model calls.

## Tests

The tests run no network calls and spend nothing: they use pydantic-ai's `FunctionModel`, which scripts each model turn, including tool calls. `backend/tests/services/test_llm.py` covers config resolution, agreement scoring, actions, the tool loop and error mapping. `backend/tests/api/test_advanced_api.py` checks, among other things, that the key never appears in a response.
