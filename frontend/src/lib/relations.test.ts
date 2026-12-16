import { describe, expect, it } from "vitest"

import { containedTouching, scene } from "@/test/fixtures"
import { partnersOf, relationLabel } from "./relations"

describe("relations", () => {
  it("labels adjacency with its kind", () => {
    expect(relationLabel(containedTouching, "adjacency")).toBe(
      "Adjacency (sub-line)"
    )
    expect(relationLabel(containedTouching, "containment")).toBe("Containment")
  })

  it("finds the partners of a rectangle, ignoring separate pairs", () => {
    const partners = partnersOf(scene.pairs, "R1")
    expect(Object.fromEntries(partners)).toEqual({
      R2: ["containment", "adjacency"],
      R3: ["intersection"],
    })
    expect(partnersOf(scene.pairs, "R2").has("R3")).toBe(false)
  })
})
