import {
  RiCodeSSlashLine,
  RiPlugLine,
  RiRobot2Line,
  RiShapesLine,
  RiSparklingLine,
  RiTerminalBoxLine,
} from "@remixicon/react"

import { CodeBlock } from "@/components/code-block"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { RELATION_ORDER, RELATIONS } from "@/lib/relations"
import { REPO_URL, SWAGGER_URL } from "@/lib/links"

const RELATION_HELP: Record<string, string> = {
  containment:
    "One rectangle lies wholly inside the other (touching sides allowed).",
  intersection:
    "Interiors overlap and neither contains the other; red dots mark where the sides cross.",
  adjacency:
    "A side segment is shared: proper (equal sides), sub-line (one side within the other) or partial.",
  identical: "Both rectangles have the same geometry.",
  separate: "No relation; every pair gets at least one label.",
}

type Command = { label: string; code: string }

const API_COMMANDS: Command[] = [
  {
    label: "Classify every pair in a scene",
    code: `curl -s localhost:8000/api/v1/analyze/scene \\
  -H 'content-type: application/json' -d '{
  "rectangles": [
    {"id": "R1", "x": 0,  "y": 0, "width": 20, "height": 20},
    {"id": "R2", "x": 0,  "y": 5, "width": 5,  "height": 5},
    {"id": "R3", "x": 18, "y": 8, "width": 6,  "height": 4}
  ]}'`,
  },
  {
    label: "Classify one pair",
    code: `curl -s localhost:8000/api/v1/analyze \\
  -H 'content-type: application/json' -d '{
  "a": {"id": "A", "x": 0,  "y": 0, "width": 14, "height": 10},
  "b": {"id": "B", "x": 12, "y": 4, "width": 7,  "height": 2}}'`,
  },
  {
    label: "Generate rectangles for a scenario",
    code: `curl -s localhost:8000/api/v1/rectangles/generate \\
  -H 'content-type: application/json' -d '{"count": 4, "scenario": "mixed"}'`,
  },
]

const CLI_COMMANDS: Command[] = [
  {
    label: "From the repo root, go to the backend folder first",
    code: "cd backend",
  },
  {
    label: "Two rectangles as x,y,width,height: intersect at (14,4) and (14,6)",
    code: "uv run rectlens analyze 0,0,14,10 12,4,7,2",
  },
  {
    label: "Named rectangles, JSON output",
    code: "uv run rectlens --json analyze big=0,0,14,10 small=0,3,4,4",
  },
  {
    label: "Generate a scene and classify it",
    code: "uv run rectlens generate -n 6 -s mixed | uv run rectlens scene -",
  },
  {
    label: "Change the API log level at runtime",
    code: "uv run rectlens log-level info",
  },
]

const MCP_COMMANDS: Command[] = [
  {
    label:
      "Add the server to Claude Code (inside this repo, .mcp.json already does)",
    code: "claude mcp add --transport http rectlens http://127.0.0.1:8000/mcp",
  },
  {
    label:
      "Try the tools from Python, from the repo root: analyze_pair, analyze_scene, describe_scene, generate_rectangles and the rectlens://definitions resource",
    code: "uv run --project backend python examples/mcp_client.py",
  },
]

const A2A_COMMANDS: Command[] = [
  {
    label: "Discover the agent and its skills",
    code: "curl -s localhost:8000/.well-known/agent-card.json",
  },
  {
    label: "Send rectangles as text",
    code: `curl -s localhost:8000/a2a -H 'content-type: application/json' \\
  -H 'A2A-Version: 1.0' -d '{
  "jsonrpc": "2.0", "id": "1", "method": "SendMessage",
  "params": {"message": {"messageId": "m1", "role": "ROLE_USER",
    "parts": [{"text": "A=0,0,20,20 B=0,5,5,5 C=18,8,6,4"}]}}}'`,
  },
  {
    label: "Run the sample client, from the repo root",
    code: 'uv run --project backend python examples/a2a_client.py "A=0,0,20,20 B=0,5,5,5 C=18,8,6,4"',
  },
]

const SKILL_COMMANDS: Command[] = [
  {
    label:
      "Claude Code finds the skill inside this repo at .claude/skills/rectlens/SKILL.md. To use it in every project, from the repo root:",
    code: "mkdir -p ~/.claude/skills && cp -r .claude/skills/rectlens ~/.claude/skills/",
  },
]

function Commands({ commands }: { commands: Command[] }) {
  return commands.map((c) => (
    <CodeBlock key={c.code} label={c.label}>
      {c.code}
    </CodeBlock>
  ))
}

function DocLink({ path }: { path: string }) {
  return (
    <p>
      See{" "}
      <a
        className="underline"
        href={`${REPO_URL}/blob/main/${path}`}
        target="_blank"
        rel="noreferrer"
      >
        {path.split("#")[0]}
      </a>
      .
    </p>
  )
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {children}
      </CardContent>
    </Card>
  )
}

export function HelpPage() {
  return (
    <div className="mx-auto w-full max-w-4xl flex-1 overflow-y-auto p-6">
      <h1 className="font-heading text-xl font-bold">Help & examples</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        rectlens classifies every pair of rectangles. Relations are multi-label:
        a pair can be both containment and adjacency.
      </p>
      <Tabs defaultValue="canvas">
        <TabsList>
          <TabsTrigger value="canvas">
            <RiShapesLine /> Canvas
          </TabsTrigger>
          <TabsTrigger value="api">
            <RiCodeSSlashLine /> API
          </TabsTrigger>
          <TabsTrigger value="cli">
            <RiTerminalBoxLine /> CLI
          </TabsTrigger>
          <TabsTrigger value="mcp">
            <RiPlugLine /> MCP
          </TabsTrigger>
          <TabsTrigger value="a2a">
            <RiRobot2Line /> A2A
          </TabsTrigger>
          <TabsTrigger value="skills">
            <RiSparklingLine /> Skills
          </TabsTrigger>
        </TabsList>
        <TabsContent value="canvas" className="flex flex-col gap-4">
          <Section title="Using the canvas">
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <kbd>R</kbd> draw a rectangle by dragging; <kbd>V</kbd> select,
                move and resize.
              </li>
              <li>
                <b>Generate</b> asks the API for N rectangles (random or a
                scenario).
              </li>
              <li>
                With <b>Auto-analyze</b> on, every change is classified;
                otherwise press <b>Analyze</b>.
              </li>
              <li>
                Select a rectangle to colour its partners by relation; hover a
                pair to see its points/segments.
              </li>
              <li>
                <kbd>Del</kbd>/<kbd>Backspace</kbd> deletes the selection.
              </li>
              <li>
                <b>Advanced mode</b> (Settings): pick a vendor, model and key
                for a <b>Vision</b> check graded by the engine, and a{" "}
                <b>Chat</b> that edits the canvas. The key stays in your
                browser. <DocLink path="docs/modes.md" />
              </li>
            </ul>
          </Section>
          <Section title="Relations">
            <ul className="space-y-2">
              {RELATION_ORDER.map((r) => (
                <li key={r} className="flex items-start gap-2">
                  <Badge className={RELATIONS[r].badge}>
                    {RELATIONS[r].label}
                  </Badge>
                  <span>{RELATION_HELP[r]}</span>
                </li>
              ))}
            </ul>
          </Section>
        </TabsContent>
        <TabsContent value="api">
          <Section
            title="REST API"
            description="Every client (UI, CLI, agents) goes through the same API."
          >
            <p>
              Interactive docs:{" "}
              <a
                className="underline"
                href={SWAGGER_URL}
                target="_blank"
                rel="noreferrer"
              >
                Swagger UI
              </a>
              . Errors share one shape:{" "}
              <code>{"{code, message, details}"}</code>.
            </p>
            <Commands commands={API_COMMANDS} />
          </Section>
        </TabsContent>
        <TabsContent value="cli">
          <Section
            title="Command line"
            description="rectlens calls the API (RECTLENS_API_URL). With backend/.venv activated, you can drop the uv run."
          >
            <Commands commands={CLI_COMMANDS} />
            <DocLink path="docs/cli.md" />
          </Section>
        </TabsContent>
        <TabsContent value="mcp">
          <Section
            title="MCP server"
            description="Streamable HTTP at /mcp — tools for LLM agents such as Claude."
          >
            <Commands commands={MCP_COMMANDS} />
            <DocLink path="docs/agents.md#mcp" />
          </Section>
        </TabsContent>
        <TabsContent value="a2a">
          <Section
            title="A2A agent"
            description="Agent2Agent v1.0: send rectangles as data or text, get a summary plus the full analysis."
          >
            <Commands commands={A2A_COMMANDS} />
            <DocLink path="docs/agents.md#a2a" />
          </Section>
        </TabsContent>
        <TabsContent value="skills">
          <Section
            title="Claude skill"
            description="Teaches Claude when to use rectlens and how to report multi-label results."
          >
            <Commands commands={SKILL_COMMANDS} />
            <DocLink path="docs/agents.md#claude-skill" />
          </Section>
        </TabsContent>
      </Tabs>
    </div>
  )
}
