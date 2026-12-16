import {
  RiChatNewLine,
  RiErrorWarningLine,
  RiLightbulbLine,
  RiLoader4Line,
  RiSendPlaneLine,
} from "@remixicon/react"
import { useMutation } from "@tanstack/react-query"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { api, unwrap, type RectangleIn } from "@/lib/api"
import { nodesToRectangles, saveScene, type RectNode } from "@/lib/scene"
import { cn } from "@/lib/utils"
import {
  getChat,
  resetChat,
  updateChat,
  useChat,
  type Action,
} from "./chat-store"
import { llmRequest, useLLMSettings } from "./llm-settings"

/** Prompt suggestions, grouped by what they ask the assistant to do. */
export const SUGGESTIONS: { group: string; prompts: string[] }[] = [
  {
    group: "Build",
    prompts: [
      "Make 3 rectangles where R1 contains R2 and R3 sits on R1's right side",
      "Draw two rectangles that cross, with 2 intersection points",
      "Show one example of each adjacency: proper, sub-line and partial",
      "Build a scene with containment, intersection and adjacency at once",
      "Draw a 3×3 grid of squares that touch their neighbours",
    ],
  },
  {
    group: "Explain",
    prompts: [
      "Explain how R1 and R2 relate",
      "Which rectangles touch R1, and on which sides?",
      "Describe the whole scene in plain English",
      "What is the difference between sub-line and partial adjacency?",
    ],
  },
  {
    group: "Change",
    prompts: [
      "Move R2 so it only touches R1 at a corner",
      "Make R2 share R1's whole left side (proper adjacency)",
      "Resize R1 so it contains every other rectangle",
      "Delete the rectangles that don't relate to any other",
    ],
  },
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
  // Messages and draft live outside the component, so they survive page
  // switches; a reply that lands while another page is open is kept too.
  const { messages, draft, pending } = useChat()
  const setDraft = (text: string) => updateChat({ draft: text })

  const send = useMutation({
    mutationFn: async ({
      message,
      history,
    }: {
      message: string
      history: { role: "user" | "assistant"; content: string }[]
    }) => {
      const { llm, header } = llmRequest(settings)
      return unwrap(
        await api.POST("/api/v1/advanced/chat", {
          params: { header },
          body: {
            llm,
            message,
            rectangles: nodesToRectangles(nodes),
            history,
          },
        })
      )
    },
    onMutate: ({ message }) =>
      updateChat((s) => ({
        messages: [...s.messages, { role: "user", content: message }],
        draft: "",
        pending: true,
      })),
    onSuccess: (result) => {
      updateChat((s) => ({
        messages: [
          ...s.messages,
          {
            role: "assistant",
            content: result.message,
            actions: result.actions,
          },
        ],
      }))
      if (result.actions.length) {
        // Also keep the scene in its store, in case the canvas page is not
        // open when the reply arrives.
        saveScene(result.rectangles)
        onApply(result.rectangles)
      }
    },
    onSettled: () => updateChat({ pending: false }),
  })

  const submit = (text: string) => {
    if (!text.trim() || getChat().pending) return
    send.mutate({
      message: text.trim(),
      history: messages.map(({ role, content }) => ({ role, content })),
    })
  }

  const newChat = () => {
    resetChat()
    send.reset()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {messages.length > 0 && (
        <div className="flex items-center justify-between border-b px-3 py-1.5">
          <span className="text-xs text-muted-foreground">
            {messages.length} message{messages.length === 1 ? "" : "s"}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={newChat}
            disabled={pending}
          >
            <RiChatNewLine data-icon="inline-start" /> New chat
          </Button>
        </div>
      )}
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-2 p-3">
          {messages.length === 0 && (
            <div className="space-y-3 text-xs text-muted-foreground">
              <p>Ask about the canvas or tell the assistant what to draw.</p>
              {SUGGESTIONS.map(({ group, prompts }) => (
                <div key={group} className="space-y-1.5">
                  <p className="font-medium text-foreground">{group}</p>
                  {prompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className="block w-full rounded-md border px-2 py-1.5 text-left hover:bg-muted/60"
                      onClick={() => submit(p)}
                    >
                      {p}
                    </button>
                  ))}
                </div>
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
          {pending && (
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
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Suggestions"
              title="Suggestions"
            >
              <RiLightbulbLine />
            </Button>
          </PopoverTrigger>
          <PopoverContent side="top" align="start" className="w-80 p-2">
            {SUGGESTIONS.map(({ group, prompts }) => (
              <div key={group} className="mb-1 last:mb-0">
                <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
                  {group}
                </p>
                {prompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="block w-full rounded-sm px-2 py-1 text-left text-xs hover:bg-muted"
                    onClick={() => setDraft(p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
            ))}
          </PopoverContent>
        </Popover>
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
          disabled={!draft.trim() || pending}
        >
          <RiSendPlaneLine />
        </Button>
      </form>
    </div>
  )
}
