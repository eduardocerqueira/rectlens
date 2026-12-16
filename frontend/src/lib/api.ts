/** Typed API client. Types are generated from the FastAPI schema (scripts/gen-api.sh). */
import createClient from "openapi-fetch"

import type { components, paths } from "@/api/schema"

export type Schemas = components["schemas"]
export type RectangleIn = Schemas["RectangleIn"]
export type SceneAnalysis = Schemas["SceneAnalysisOut"]
export type PairAnalysis = Schemas["PairAnalysisOut"]
export type Relation = Schemas["Relation"]
export type Scenario = Schemas["Scenario"]
export type LogLevel = Schemas["LogLevelBody"]["level"]

export const api = createClient<paths>({
  baseUrl: "",
  headers: { "X-RectLens-Client": "ui" },
})

/** Unwrap an openapi-fetch result, throwing the API's uniform error message. */
export function unwrap<T>(result: {
  data?: T
  error?: unknown
  response: Response
}): T {
  if (result.data !== undefined) return result.data
  const err = result.error as { message?: string } | undefined
  throw new Error(err?.message ?? `HTTP ${result.response.status}`)
}
