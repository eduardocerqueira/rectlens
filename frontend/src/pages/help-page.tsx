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

const API_EXAMPLE = `
curl -s localhost:8000/api/v1/analyze/scene \\
  -H 'content-type: application/json' -d '{
  "rectangles": [
    {"id": "R1", "x": 0,  "y": 0, "width": 20, "height": 20},
    {"id": "R2", "x": 0,  "y": 5, "width": 5,  "height": 5},
    {"id": "R3", "x": 18, "y": 8, "width": 6,  "height": 4}
  ]}'
`

const CLI_EXAMPLE = `
rectlens analyze 0,0,14,10 12,4,7,2          # intersection at (14,4) (14,6)
rectlens --json analyze big=0,0,14,10 small=0,3,4,4
rectlens generate -n 6 -s mixed | rectlens scene -
rectlens log-level info
`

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
          <TabsTrigger value="canvas">Canvas</TabsTrigger>
          <TabsTrigger value="api">API</TabsTrigger>
          <TabsTrigger value="cli">CLI</TabsTrigger>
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
            <CodeBlock>{API_EXAMPLE}</CodeBlock>
          </Section>
        </TabsContent>
        <TabsContent value="cli">
          <Section
            title="Command line"
            description="rectlens calls the API (RECTLENS_API_URL)."
          >
            <CodeBlock>{CLI_EXAMPLE}</CodeBlock>
            <p>
              See{" "}
              <a
                className="underline"
                href={`${REPO_URL}/blob/main/docs/cli.md`}
                target="_blank"
                rel="noreferrer"
              >
                docs/cli.md
              </a>
              .
            </p>
          </Section>
        </TabsContent>
      </Tabs>
    </div>
  )
}
