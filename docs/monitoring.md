# Monitoring

The API records what it serves in a local SQLite database, and the **Monitoring** page in the UI shows it.

![Monitoring overview](images/monitoring.png)

## What is recorded

| Table | One row per | Fields |
|---|---|---|
| `requests` | Call to `/api`, `/mcp`, `/a2a` or `/.well-known` | client, method, path, status, duration, request id |
| `analyses` | Pair, scene or generate run by the engine | client, kind, rectangles, pairs, count per relation, duration |
| `agents` | MCP tool call, A2A message or LLM run | protocol, operation, caller, vendor, model, tokens in/out, duration, ok/error, vision agreement |
| `logs` | Log record at INFO or above (DEBUG too when the log level is DEBUG), whatever the log level | level, logger, message |

The client comes from the `X-RectLens-Client` header (`ui`, `cli`); MCP and A2A calls are tagged `mcp` and `a2a`. A call without the header (curl, Swagger's *Try it out*, your own scripts) is `http`, shown as **Other clients**. Engine work done by the LLM's tools is tagged `llm`, so the Analyses table shows how much of the engine the assistant used.

Calls to `/api/v1/monitoring` itself and health checks (`/api/v1/health`) are not recorded. API keys are never recorded: LLM rows store the vendor and model only.

## Storage

| Variable | Default | Effect |
|---|---|---|
| `RECTLENS_DATA_DIR` | unset (in memory) | Folder for `rectlens.sqlite`. `scripts/run.sh` and `scripts/dev.sh` use `./data`; the container uses the `/data` volume. |
| `RECTLENS_MONITORING_ENABLED` | `true` | `false` records nothing; the monitoring endpoints answer 503. |

Each table keeps its newest 100,000 rows. A failed write is dropped, so monitoring never breaks a request.

## UI

**Monitoring** in the header opens the page. It has a time window (5 minutes to all data; the last 5 minutes by default), a **Live** switch that refreshes every 5 seconds, and these tabs:

- **Overview**: tiles for API calls and errors, p95/p50 latency, analyses, agent calls, LLM tokens and mean vision agreement. Charts show API calls over time per client, relations found, and agent calls per protocol, plus a count of log records per level.
- **API calls**, **Analyses**, **Agents**, **Logs**: paged tables with a filter (client, protocol or level) and **Export CSV**, which exports the filtered rows.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/monitoring/summary?window=1h` | Totals, latency percentiles, relation counts, token use, timeline |
| `GET` | `/monitoring/requests` | Rows; filters `client`, `method`, `status` |
| `GET` | `/monitoring/analyses` | Rows; filters `client`, `kind` |
| `GET` | `/monitoring/agents` | Rows; filters `protocol` (`mcp`, `a2a`, `llm`), `operation` |
| `GET` | `/monitoring/logs` | Rows; filter `level` |
| `GET` | `/monitoring/export/{table}.csv` | CSV of a table for the window and the list route's filters, oldest first, ISO 8601 UTC times |
| `DELETE` | `/monitoring/data` | Clear every table |

`window` is `5m`, `15m`, `1h`, `24h`, `7d` or `all`. List routes take `limit` (1–1000) and `offset` and return `{items, total}`, newest first.

```bash
curl -s 'http://127.0.0.1:8000/api/v1/monitoring/summary?window=24h' | jq .requests
curl -s 'http://127.0.0.1:8000/api/v1/monitoring/agents?protocol=llm&limit=5' | jq '.items[]'
curl -o requests.csv 'http://127.0.0.1:8000/api/v1/monitoring/export/requests.csv?window=7d'
```
