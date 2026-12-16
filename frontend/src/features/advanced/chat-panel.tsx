import {
  RiErrorWarningLine,
  RiLoader4Line,
  RiSendPlaneLine,
} from "@remixicon/react"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { api, unwrap, type RectangleIn, type Schemas } from "@/lib/api"
import { nodesToRectangles, type RectNode } from "@/lib/scene"
import { cn } from "@/lib/utils"
import { llmRequest, useLLMSettings } from "./llm-settings"

type Action = Schemas["ChatResult"]["actions"][number]
type Message = {
  role: "user" | "assistant"
  content: string
  actions?: Action[]
}

const EXAMPLES = [
  "Make 3 rectangles where R1 contains R2 and R3 sits on R1's right side",
  "Explain how R1 and R2 relate",
  "Move R2 so it only touches R1 at a corner",
]

export function actionLabel(a: Action): string {
  return a.op === "clear" ? "clear" : `${a.op} ${a.id}`
}

/** Natural language in, canvas actions out; the agent checks layouts with the engine. */
export function ChatPanel({
  nodes,
  onApply,
}: {
  nodes: RectNode[]
  onApply: (rectangles: RectangleIn[]) => void
}) {
  const settings = useLLMSettings()
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState("")

  const send = useMutation({
    mutationFn: async (message: string) => {
      const { llm, header } = llmRequest(settings)
      return unwrap(
        await api.POST("/api/v1/advanced/chat", {
          params: { header },
          body: {
            llm,
            message,
            rectangles: nodesToRectangles(nodes),
            history: messages.map(({ role, content }) => ({ role, content })),
          },
        })
      )
    },
    onMutate: (message) => {
      setMessages((m) => [...m, { role: "user", content: message }])
      setDraft("")
    },
    onSuccess: (result) => {
      setMessages((m) => [
        ...m,
        { role: "assistant", content: result.message, actions: result.actions },
      ])
      if (result.actions.length) onApply(result.rectangles)
    },
  })

  const submit = (text: string) => {
    if (text.trim() && !send.isPending) send.mutate(text.trim())
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-2 p-3">
          {messages.length === 0 && (
            <div className="space-y-2 text-xs text-muted-foreground">
              <p>Ask about the canvas or tell the assistant what to draw.</p>
              {EXAMPLES.map((e) => (
                <button
                  key={e}
                  type="button"
                  className="block w-full rounded-md border px-2 py-1.5 text-left hover:bg-muted/60"
                  onClick={() => submit(e)}
                >
                  {e}
                </button>
              ))}
            </div>
          )}
          {messages.map((m, i) => (
            <div
              key={i}
              className={cn(
                "max-w-[90%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap",
                m.role === "user"
                  ? "ml-auto bg-primary text-primary-foreground"
                  : "bg-muted"
              )}
            >
              {m.content}
              {m.actions && m.actions.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {m.actions.map((a, j) => (
                    <Badge
                      key={j}
                      variant="outline"
                      className="font-mono text-[10px]"
                    >
                      {actionLabel(a)}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          ))}
          {send.isPending && (
            <RiLoader4Line className="size-4 animate-spin text-muted-foreground" />
          )}
          {send.error && (
            <p className="flex items-center gap-1 text-xs text-destructive">
              <RiErrorWarningLine className="size-3.5 shrink-0" />{" "}
              {send.error.message}
            </p>
          )}
        </div>
      </ScrollArea>
      <form
        className="flex gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault()
          submit(draft)
        }}
      >
        <Textarea
          aria-label="Message"
          value={draft}
          rows={2}
          className="min-h-0 resize-none"
          placeholder="e.g. add a rectangle inside R1"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              submit(draft)
            }
          }}
        />
        <Button
          type="submit"
          size="icon"
          aria-label="Send"
          disabled={!draft.trim() || send.isPending}
        >
          <RiSendPlaneLine />
        </Button>
      </form>
    </div>
  )
}
