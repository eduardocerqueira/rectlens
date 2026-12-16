import { useSyncExternalStore } from "react"

import type { Schemas } from "@/lib/api"

export type Mode = "basic" | "advanced"
export type Vendor = Schemas["Vendor"]

export type LLMSettings = {
  mode: Mode
  vendor: Vendor
  /** Empty = the server's default model for the vendor. */
  model: string
  baseUrl: string
  /** Kept in this browser only and sent per request in a header. */
  apiKey: string
  /** Keep the key across browser sessions (localStorage) instead of this tab only. */
  remember: boolean
}

const PREFS = "rectlens.llm"
const KEY = "rectlens.llm.key"

export const DEFAULT_LLM_SETTINGS: LLMSettings = {
  mode: "basic",
  vendor: "anthropic",
  model: "",
  baseUrl: "",
  apiKey: "",
  remember: false,
}

function load(): LLMSettings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PREFS) ?? "{}")
    const prefs = typeof saved === "object" && saved !== null ? saved : {}
    // Keep only saved values of the expected type; a bad one falls back to the default.
    const settings = Object.fromEntries(
      Object.entries(DEFAULT_LLM_SETTINGS).map(([k, fallback]) => {
        const value = (prefs as Record<string, unknown>)[k]
        return [k, typeof value === typeof fallback ? value : fallback]
      })
    ) as LLMSettings
    if (settings.mode !== "advanced") settings.mode = "basic"
    settings.apiKey =
      (settings.remember ? localStorage : sessionStorage).getItem(KEY) ?? ""
    return settings
  } catch {
    return DEFAULT_LLM_SETTINGS
  }
}

function persist({ apiKey, ...prefs }: LLMSettings) {
  localStorage.setItem(PREFS, JSON.stringify(prefs))
  const [keep, drop] = prefs.remember
    ? [localStorage, sessionStorage]
    : [sessionStorage, localStorage]
  drop.removeItem(KEY)
  if (apiKey) keep.setItem(KEY, apiKey)
  else keep.removeItem(KEY)
}

let state = load()
const listeners = new Set<() => void>()

export function updateLLMSettings(patch: Partial<LLMSettings>) {
  state = { ...state, ...patch }
  persist(state)
  listeners.forEach((notify) => notify())
}

export function useLLMSettings(): LLMSettings {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => state
  )
}

/** Body field and header for an advanced-mode request. */
export function llmRequest(s: LLMSettings) {
  return {
    llm: {
      vendor: s.vendor,
      model: s.model.trim() || null,
      base_url:
        s.vendor === "openai-compatible" ? s.baseUrl.trim() || null : null,
    },
    header: s.apiKey ? { "X-LLM-API-Key": s.apiKey } : {},
  }
}

/** Short "vendor · model" label for buttons and usage lines. */
export function modelLabel(s: LLMSettings, defaultModel?: string | null) {
  return `${s.vendor} · ${s.model.trim() || defaultModel || "default model"}`
}
