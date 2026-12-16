import type { PairAnalysis, Relation } from "@/lib/api"

/** Display metadata per relation; colours are shared by badges, overlay and nodes. */
export const RELATIONS: Record<
  Relation,
  { label: string; color: string; badge: string }
> = {
  containment: {
    label: "Containment",
    color: "#2563eb",
    badge: "bg-blue-600/15 text-blue-700 dark:text-blue-300",
  },
  intersection: {
    label: "Intersection",
    color: "#e11d48",
    badge: "bg-rose-600/15 text-rose-700 dark:text-rose-300",
  },
  adjacency: {
    label: "Adjacency",
    color: "#d97706",
    badge: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
  },
  identical: {
    label: "Identical",
    color: "#7c3aed",
    badge: "bg-violet-600/15 text-violet-700 dark:text-violet-300",
  },
  separate: {
    label: "Separate",
    color: "#737373",
    badge: "bg-muted text-muted-foreground",
  },
}

export const RELATION_ORDER: Relation[] = [
  "containment",
  "intersection",
  "adjacency",
  "identical",
  "separate",
]

/** Human label for one relation of a pair, e.g. "Adjacency (sub-line)". */
export function relationLabel(pair: PairAnalysis, relation: Relation): string {
  const base = RELATIONS[relation].label
  return relation === "adjacency" && pair.adjacency.kind
    ? `${base} (${pair.adjacency.kind})`
    : base
}

/** Relations between `id` and every other rectangle, for highlighting partners. */
export function partnersOf(
  pairs: PairAnalysis[],
  id: string
): Map<string, Relation[]> {
  const partners = new Map<string, Relation[]>()
  for (const pair of pairs) {
    const other =
      pair.a.id === id ? pair.b.id : pair.b.id === id ? pair.a.id : null
    if (other && !pair.relations.includes("separate"))
      partners.set(other, pair.relations)
  }
  return partners
}
