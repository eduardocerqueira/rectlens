import { RiSettings3Line } from "@remixicon/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { useTheme } from "@/components/theme-provider"
import { AdvancedSettings } from "@/features/advanced/advanced-settings"
import {
  updateLLMSettings,
  useLLMSettings,
  type Mode,
} from "@/features/advanced/llm-settings"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { api, unwrap, type LogLevel } from "@/lib/api"

const LEVELS: LogLevel[] = ["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"]

export function SettingsSheet() {
  const { theme, setTheme } = useTheme()
  const { mode } = useLLMSettings()
  const queryClient = useQueryClient()
  const logLevel = useQuery({
    queryKey: ["log-level"],
    queryFn: async () => unwrap(await api.GET("/api/v1/settings/log-level")),
  })
  const setLevel = useMutation({
    mutationFn: async (level: LogLevel) =>
      unwrap(await api.PUT("/api/v1/settings/log-level", { body: { level } })),
    onSuccess: (data) => {
      queryClient.setQueryData(["log-level"], data)
      toast.success(`API log level set to ${data.level}`)
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label="Settings">
          <RiSettings3Line />
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Settings</SheetTitle>
          <SheetDescription>Mode, logging and appearance.</SheetDescription>
        </SheetHeader>
        <FieldGroup className="px-4">
          <Field>
            <FieldLabel htmlFor="mode">Mode</FieldLabel>
            <Select
              value={mode}
              onValueChange={(v) => updateLLMSettings({ mode: v as Mode })}
            >
              <SelectTrigger id="mode" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="basic">Basic — local algorithms</SelectItem>
                <SelectItem value="advanced">
                  Advanced — LLM + vision
                </SelectItem>
              </SelectContent>
            </Select>
            <FieldDescription>
              {mode === "basic"
                ? "The deterministic geometry engine on the API classifies every pair."
                : "Adds a vision check (an LLM reads the canvas, the engine verifies it) and a chat that edits the canvas."}
            </FieldDescription>
          </Field>
          {mode === "advanced" && <AdvancedSettings />}
          <Field>
            <FieldLabel htmlFor="log-level">API log level</FieldLabel>
            <Select
              value={logLevel.data?.level}
              onValueChange={(v) => setLevel.mutate(v as LogLevel)}
              disabled={!logLevel.data}
            >
              <SelectTrigger id="log-level" className="w-full">
                <SelectValue placeholder="…" />
              </SelectTrigger>
              <SelectContent>
                {LEVELS.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>
              Changes the server log level at runtime (default ERROR).
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="theme">Theme</FieldLabel>
            <Select
              value={theme}
              onValueChange={(v) => setTheme(v as typeof theme)}
            >
              <SelectTrigger id="theme" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="system">System</SelectItem>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </FieldGroup>
      </SheetContent>
    </Sheet>
  )
}
