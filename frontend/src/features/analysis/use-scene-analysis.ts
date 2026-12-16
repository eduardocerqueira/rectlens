import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import { api, unwrap, type RectangleIn } from "@/lib/api"
import { geometryKey } from "@/lib/scene"

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return delay === 0 ? value : debounced
}

/**
 * Classify every pair on the canvas through `POST /analyze/scene`.
 * With `auto`, it re-runs (debounced) whenever geometry changes; otherwise only
 * when `analyzeNow` is called. Results are cached per geometry.
 */
export function useSceneAnalysis(rects: RectangleIn[], auto: boolean) {
  const debounced = useDebounced(rects, auto ? 300 : 0)
  const key = geometryKey(debounced)
  const [manualKey, setManualKey] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ["scene", key],
    queryFn: async () =>
      unwrap(
        await api.POST("/api/v1/analyze/scene", {
          body: { rectangles: debounced },
        })
      ),
    enabled: debounced.length > 0 && (auto || manualKey === key),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  })

  const current = geometryKey(rects)
  const analysis = rects.length > 0 ? query.data : undefined
  const analysedKey = analysis ? geometryKey(analysis.rectangles) : null

  return {
    analysis,
    error: query.error,
    isFetching: query.isFetching,
    /** The shown result no longer matches the canvas (manual mode). */
    isStale: analysis !== undefined && analysedKey !== current,
    analyzeNow: () =>
      manualKey === current ? query.refetch() : setManualKey(current),
  }
}
