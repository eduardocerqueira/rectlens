# Agents: MCP, A2A and Claude skill

rectlens is built for agents. The API process serves two agent protocols and the repo ships a Claude skill. All of them call the same service layer as the REST API, so the results, limits and errors are identical everywhere.

| Interface | Endpoint | Best for |
|---|---|---|
| **MCP** (Model Context Protocol) | `http://127.0.0.1:8000/mcp` (streamable HTTP) | LLM apps and assistants such as Claude Code or Claude Desktop |
| **A2A** (Agent2Agent, v1.0) | Agent card at `/.well-known/agent-card.json`, JSON-RPC at `/a2a` | Other autonomous agents delegating a task |
| **Claude skill** | [`.claude/skills/rectlens/SKILL.md`](../.claude/skills/rectlens/SKILL.md) | Teaching Claude when and how to use rectlens |

Start the server first with `./scripts/run.sh`, `rectlens serve` or the container.

## MCP

| Tool | Does |
|---|---|
| `analyze_pair(a, b)` | Classifies one pair (structured output) |
| `analyze_scene(rectangles)` | Classifies every pair, with per-rectangle summaries and totals |
| `describe_scene(rectangles)` | Returns a plain-English summary of the related pairs |
| `generate_rectangles(count, scenario, seed)` | Generates example scenes |

The resource `rectlens://definitions` holds the formal relation definitions. Every tool is annotated read-only, and the server sends instructions that explain the coordinate model.

**Claude Code.** This repo ships [`.mcp.json`](../.mcp.json), so `claude` started here offers to enable the `rectlens` server. From anywhere else:

```sh
claude mcp add --transport http rectlens http://127.0.0.1:8000/mcp
```

Then ask, for example: *"Use rectlens to check how A=0,0,20,20, B=0,5,5,5 and C=18,8,6,4 relate"*.

**Python** ([`examples/mcp_client.py`](../examples/mcp_client.py)):

```sh
uv run --project backend python examples/mcp_client.py
# tools: analyze_pair, analyze_scene, describe_scene, generate_rectangles
# - R1–R2: containment, adjacency (sub-line); R1 contains R2; ...
```

For safety, when bound to localhost the server enables MCP's DNS-rebinding protection, which only accepts `localhost` or `127.0.0.1` Host headers.

## A2A

The agent card advertises two skills: **Analyze rectangles** and **Generate and analyze**. A message can carry:

- a **data part**: `{"rectangles": [...]}` for a scene, or `{"a": {...}, "b": {...}}` for a pair;
- **text** with rectangles written as `x,y,width,height`, e.g. `A=0,0,14,10 B=12,4,7,2`;
- **text** such as `generate 6 mixed`.

The reply is a message with a **text part** (the summary) and a **data part** (the full analysis JSON). These skills are deterministic: no LLM is involved.

Any other text goes to the advanced-mode assistant when the server has its own LLM configured (`RECTLENS_LLM_*`, see [modes](modes.md)). The reply then carries the assistant's answer, plus a data part with the canvas actions and resulting rectangles. Without a server LLM, the agent replies with its help text.

```sh
curl -s localhost:8000/a2a -H 'content-type: application/json' -H 'A2A-Version: 1.0' -d '{
  "jsonrpc": "2.0", "id": "1", "method": "SendMessage",
  "params": {"message": {"messageId": "m1", "role": "ROLE_USER",
                         "parts": [{"text": "A=0,0,20,20 B=0,5,5,5 C=18,8,6,4"}]}}}'
```

**Python** ([`examples/a2a_client.py`](../examples/a2a_client.py)) discovers the agent through its card, then sends the message:

```sh
uv run --project backend python examples/a2a_client.py "A=0,0,20,20 B=0,5,5,5 C=18,8,6,4"
```

Set `RECTLENS_PUBLIC_URL` so the agent card advertises the externally reachable URL, for example behind a proxy.

## Claude skill

[`.claude/skills/rectlens/SKILL.md`](../.claude/skills/rectlens/SKILL.md) is discovered automatically by Claude Code in this repo. To use it everywhere, copy it to `~/.claude/skills/rectlens/`. It tells Claude when to use rectlens (rectangles, bounding boxes, layout regions), how to call it (MCP, then CLI, then REST), and how to report multi-label results.

## Observability

Requests to `/mcp` and `/a2a` are logged with `client=mcp` or `client=a2a`. Set the log level to `INFO` to see them.
