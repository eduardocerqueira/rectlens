# Web UI

The UI is a React app (Vite, shadcn/ui in the Lyra style, Nunito Sans, Remix Icon, React Flow) in [`frontend/`](../frontend). It never computes geometry itself: every classification comes from the API.

## Canvas

![Canvas with a generated mixed scene](images/canvas.png)

| Action | How |
|---|---|
| Draw a rectangle | <kbd>R</kbd> (or the rectangle tool), then drag; you can draw inside another rectangle. Coordinates snap to a 10-unit grid, finer when zoomed in (down to 1 unit at high zoom, so small shapes stay easy to draw and resize), and the tool returns to select |
| Select, move or resize | <kbd>V</kbd>, then drag a shape, or drag its handles when selected |
| Generate N rectangles | **Generate**: count, scenario (mixed, random, containment, intersection, adjacency), optional seed. They are added to the right of the current rectangles |
| Analyze | **Auto-analyze** (debounced, on by default) re-classifies after every change; **Analyze** runs it on demand |
| Delete | <kbd>Del</kbd> / <kbd>Backspace</kbd>, or the bin button; **Clear** empties the canvas |
| Line width | The pen button: 1 to 6 px, remembered in the browser. Lines, labels and markers keep their size on screen at any zoom |
| Axes | The ruler button shows X and Y rulers along the top and left of one rectangle: the first one, or the last one you clicked. Ticks count from 0, and the rectangle's start and end on each axis are marked with guides to its sides. Remembered in the browser |
| Zoom and fit | Scroll or the **+**/**−** buttons zoom from 0.1× to 40×, so a 10 × 10 rectangle can fill the view. **Fit view** frames every rectangle; it also runs after **Generate** and after the chat changes the canvas |

Coordinates are canvas units in the mathematical convention, as in the API: `(x, y)` is a rectangle's bottom-left corner and `y` grows upwards. An empty canvas opens with the origin, marked `0,0`, near its bottom-left corner.

The canvas keeps its rectangles while you visit other pages. Only **Clear** or reloading the app empties it.

The **Analysis** panel lists every pair with one badge per relation (e.g. *Containment* + *Adjacency (sub-line)*). It also shows the totals, which double as filters, and has a **Rectangles** tab with each rectangle's summary.

- Hover a pair to see only its intersection points (red dots) and shared segments (amber lines).
- Select a rectangle, on the canvas or in the Rectangles tab, to colour its partners by relation and dim the unrelated ones.

![R1 selected: partners coloured by relation](images/canvas-selected.png)

## Advanced mode

With **Settings → Mode → Advanced**, choose a vendor, a model and an API key. The panel then gets three tabs, each with an icon; the selected one is filled with the primary colour:

- **Engine**: the analysis above.
- **Vision**: sends a picture of the canvas to the LLM. The engine grades the answer pair by pair and shows an agreement score, mismatches first. The last result stays across tab and page switches, and during a new check, until **Clear** removes it. If the canvas has changed since the check, a note says so.
- **Chat**: ask questions or give commands such as *"put a rectangle inside R1"*. The answer's actions update the canvas. With an empty chat, suggested prompts are listed by group (Build, Explain, Change); click one to send it. The lightbulb next to the input offers them at any time and puts the chosen one in the input. **New chat** clears the conversation. The conversation and any unsent text stay across tab and page switches; a reply that arrives while another page is open is kept, and its changes reach the canvas. A reload starts a fresh chat.

The key stays in the browser and goes out in a header, one request at a time. See [modes](modes.md).

## Monitoring

The **Monitoring** page shows what the API served: KPI tiles, API calls over time per client, relations found and agent calls per protocol, then paged tables of API calls, analyses, agent calls and logs with filters and CSV export. A **Live** switch refreshes it every 5 seconds. See [monitoring](monitoring.md).

## Header

The header shows the version (from `/api/v1/info`) and links to **Canvas**, **Monitoring** and **Help**. Icon buttons open Swagger (`/docs`, in a new tab), the docs, the demo videos and the GitHub repo. There is also a theme toggle and **Settings**, which holds the mode, the API log level (changed at runtime) and the theme.

**Help** has a tab for each way in: Canvas, API, CLI, MCP, A2A and Skills. Each command sits in its own block, with a line saying what it does and a button that copies it.

## API types

`frontend/src/api/schema.d.ts` is generated from the FastAPI OpenAPI schema by `scripts/gen-api.sh`, and `scripts/lint.sh` fails when it is stale. That keeps the UI and the API in sync at compile time.

## Running

- `./scripts/run.sh` builds the UI once and serves it from the API at http://127.0.0.1:8000.
- `./scripts/dev.sh` runs the API with reload on :8000 and Vite with HMR on http://localhost:5173, which proxies `/api` and `/docs` to the API.
