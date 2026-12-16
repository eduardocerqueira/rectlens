import { renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  DEFAULT_LLM_SETTINGS,
  llmRequest,
  modelLabel,
  updateLLMSettings,
} from "./llm-settings"

const KEY = "rectlens.llm.key"

describe("LLM settings", () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    updateLLMSettings({ ...DEFAULT_LLM_SETTINGS })
  })

  it("keeps the key out of the persisted preferences", () => {
    updateLLMSettings({ mode: "advanced", apiKey: "sk-1" })
    expect(localStorage.getItem("rectlens.llm")).not.toContain("sk-1")
    expect(JSON.parse(localStorage.getItem("rectlens.llm")!).mode).toBe(
      "advanced"
    )
  })

  it("stores the key for this tab unless asked to remember it", () => {
    updateLLMSettings({ apiKey: "sk-1" })
    expect(sessionStorage.getItem(KEY)).toBe("sk-1")
    expect(localStorage.getItem(KEY)).toBeNull()

    updateLLMSettings({ remember: true })
    expect(localStorage.getItem(KEY)).toBe("sk-1")
    expect(sessionStorage.getItem(KEY)).toBeNull()

    updateLLMSettings({ apiKey: "" })
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it("builds the request body and key header", () => {
    const s = {
      ...DEFAULT_LLM_SETTINGS,
      apiKey: "sk-1",
      model: " m ",
      baseUrl: "http://x",
    }
    expect(llmRequest(s)).toEqual({
      llm: { vendor: "anthropic", model: "m", base_url: null },
      header: { "X-LLM-API-Key": "sk-1" },
    })
    const local = { ...s, vendor: "openai-compatible" as const, apiKey: "" }
    expect(llmRequest(local)).toEqual({
      llm: { vendor: "openai-compatible", model: "m", base_url: "http://x" },
      header: {},
    })
    expect(modelLabel(DEFAULT_LLM_SETTINGS, "claude-opus-5-5")).toBe(
      "anthropic · claude-opus-5-5"
    )
  })

  it("ignores saved preferences of the wrong type", async () => {
    localStorage.setItem(
      "rectlens.llm",
      JSON.stringify({
        mode: "advanced",
        model: null,
        baseUrl: 5,
        remember: "yes",
      })
    )
    vi.resetModules()
    const fresh = await import("./llm-settings")
    const { result } = renderHook(() => fresh.useLLMSettings())
    expect(result.current).toMatchObject({
      mode: "advanced",
      model: "",
      baseUrl: "",
      remember: false,
    })
  })
})
