# Demos

Recorded from the real UI against a fresh API by [`scripts/demo.sh`](../../scripts/demo.sh). Each caption that names a relation is checked against the engine's answer while recording, so the videos show only what the engine reported.

## Canvas

Generate a mixed scene, draw a rectangle, and select one to colour its partners by relation.

![Canvas demo](canvas.gif)

## Moving a rectangle

Drag B around A and watch the classification change: separate, containment, containment + sub-line adjacency, intersection, sub-line adjacency, partial adjacency.

![Drag demo](drag.gif)

## Monitoring

API calls from the UI, CLI, MCP and A2A, live updates, the tables and CSV export.

![Monitoring demo](monitoring.gif)

## Advanced mode: chat and vision

With a real model (Claude Opus 5.5). The chat builds a scene from a sentence and checks it with the engine, and the rectangles land on the canvas. The vision check shows the model only a picture of the canvas, and the engine grades each pair it names. Then the chat explains a relation. The long waits for the model are cut out.

![Advanced mode demo](advanced.gif)

## Recording them again

```sh
nix develop .#demo --command ./scripts/demo.sh
```

The `demo` shell is the usual dev shell plus ffmpeg. The script builds the UI, starts the API on port 8790 with empty monitoring data, and sends some CLI, MCP and A2A traffic. Playwright ([`frontend/demo/record.ts`](../../frontend/demo/record.ts)) records the UI, and ffmpeg converts each video to a GIF here. It then joins `drag.gif` and `monitoring.gif` into `rectlens.gif`, the README's animation.

`DEMOS` records only some of them, e.g. `DEMOS=drag,monitoring`. The advanced demo (vision and chat) calls a real model, so it runs only with an Anthropic key in the environment. The script hands it to the demo API as its server-side key, so it is never typed in the browser and never shows in the video. Long waits for the model are cut from the GIF.

```sh
printf 'Anthropic API key: '; read -rs ANTHROPIC_API_KEY; echo   # works in bash and zsh
export ANTHROPIC_API_KEY
DEMOS=advanced nix develop .#demo --command ./scripts/demo.sh
```

Advanced mode is not recorded, because it needs a real LLM key. [modes.md](../modes.md) describes it.
