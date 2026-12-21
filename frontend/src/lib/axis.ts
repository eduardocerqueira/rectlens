/** Smallest "nice" step (1, 2 or 5 × 10^k) that is at least `min`. */
export function niceStep(min: number): number {
  if (!(min > 0)) return 1
  const power = 10 ** Math.floor(Math.log10(min))
  for (const m of [1, 2, 5, 10]) if (m * power >= min - 1e-9) return m * power
  return 10 * power
}

/**
 * Ruler steps in canvas units at a zoom level: minor ticks at least ~10 px apart on
 * screen, labelled major ticks every 5 or 10 minor ones (always a multiple of minor).
 */
export function axisSteps(zoom: number): { minor: number; major: number } {
  const minor = niceStep(10 / zoom)
  return { minor, major: niceStep(minor * 5) }
}

/** Multiples of `step` in [from, to], counted from 0 so every ruler lines up. */
export function ticks(from: number, to: number, step: number): number[] {
  const out: number[] = []
  const first = Math.ceil(from / step - 1e-9)
  const last = Math.floor(to / step + 1e-9)
  for (let i = first; i <= last; i++) out.push(round(i * step))
  return out
}

/** Drops float noise such as 0.30000000000000004 from tick values, and -0. */
const round = (v: number) => Math.round(v * 1e6) / 1e6 + 0
