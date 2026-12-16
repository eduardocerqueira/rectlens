import { useQuery } from "@tanstack/react-query"

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { api, unwrap } from "@/lib/api"
import { updateLLMSettings, useLLMSettings, type Vendor } from "./llm-settings"

const VENDOR_LABELS: Record<Vendor, string> = {
  anthropic: "Anthropic (Claude)",
  openai: "OpenAI",
  google: "Google (Gemini)",
  "openai-compatible": "OpenAI-compatible (Ollama, vLLM…)",
}

export function useVendors() {
  return useQuery({
    queryKey: ["advanced-vendors"],
    queryFn: async () => unwrap(await api.GET("/api/v1/advanced/vendors")),
    staleTime: Infinity,
  })
}

/** Vendor, model, endpoint and key for advanced mode. */
export function AdvancedSettings() {
  const s = useLLMSettings()
  const vendors = useVendors()
  const vendor = vendors.data?.find((v) => v.vendor === s.vendor)

  return (
    <>
      <Field>
        <FieldLabel htmlFor="vendor">Vendor</FieldLabel>
        <Select
          value={s.vendor}
          onValueChange={(v) =>
            updateLLMSettings({ vendor: v as Vendor, model: "" })
          }
        >
          <SelectTrigger id="vendor" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(VENDOR_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel htmlFor="model">Model</FieldLabel>
        <Input
          id="model"
          list="model-suggestions"
          value={s.model}
          placeholder={vendor?.default_model ?? "model name"}
          onChange={(e) => updateLLMSettings({ model: e.target.value })}
        />
        <datalist id="model-suggestions">
          {vendor?.suggestions.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <FieldDescription>
          {vendor?.default_model
            ? `Empty uses ${vendor.default_model}.`
            : "Pick or type a model that accepts images and tools."}
        </FieldDescription>
      </Field>
      {s.vendor === "openai-compatible" && (
        <Field>
          <FieldLabel htmlFor="base-url">Base URL</FieldLabel>
          <Input
            id="base-url"
            value={s.baseUrl}
            placeholder="http://localhost:11434/v1"
            onChange={(e) => updateLLMSettings({ baseUrl: e.target.value })}
          />
          <FieldDescription>
            Reached from the API server, not the browser.
          </FieldDescription>
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor="api-key">API key</FieldLabel>
        <Input
          id="api-key"
          type="password"
          autoComplete="off"
          value={s.apiKey}
          placeholder={
            vendor?.server_configured ? "optional: the server has one" : ""
          }
          onChange={(e) => updateLLMSettings({ apiKey: e.target.value })}
        />
        <FieldDescription>
          Stays in this browser and is sent per request in a header. The server
          never stores or logs it.
        </FieldDescription>
      </Field>
      <Field orientation="horizontal">
        <Switch
          id="remember-key"
          checked={s.remember}
          onCheckedChange={(remember) => updateLLMSettings({ remember })}
        />
        <FieldLabel htmlFor="remember-key">
          Remember the key on this device
        </FieldLabel>
      </Field>
    </>
  )
}
