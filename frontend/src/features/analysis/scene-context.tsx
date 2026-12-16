import { createContext, useContext } from "react"

import type { PairAnalysis, Relation, SceneAnalysis } from "@/lib/api"

/** Shared view state between the canvas, its overlay and the results panel. */
export type SceneView = {
  analysis?: SceneAnalysis
  /** Label of the selected rectangle (highlights its partners). */
  selected: string | null
  /** Pair hovered in the results panel. */
  hovered: PairAnalysis | null
  /** Only show pairs with this relation (null = all). */
  filter: Relation | null
}

export const SceneViewContext = createContext<SceneView>({
  selected: null,
  hovered: null,
  filter: null,
})

export const useSceneView = () => useContext(SceneViewContext)

/** Pairs the overlay/panel should emphasise for the current view state. */
export function visiblePairs(view: SceneView): PairAnalysis[] {
  const pairs = view.analysis?.pairs ?? []
  if (view.hovered) return [view.hovered]
  return pairs.filter(
    (p) =>
      (!view.filter || p.relations.includes(view.filter)) &&
      (!view.selected || p.a.id === view.selected || p.b.id === view.selected)
  )
}
