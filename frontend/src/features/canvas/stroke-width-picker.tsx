import { RiPenNibLine } from "@remixicon/react"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { setStrokeWidth, STROKE_WIDTHS, useStrokeWidth } from "./canvas-prefs"

/** Toolbar control for the rectangles' line width; each option shows its own line. */
export function StrokeWidthPicker() {
  const width = useStrokeWidth()
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label="Line width">
          <RiPenNibLine />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2" align="start">
        <p className="mb-2 px-1 text-xs text-muted-foreground">Line width</p>
        <ToggleGroup
          type="single"
          size="sm"
          value={String(width)}
          onValueChange={(v) => v && setStrokeWidth(Number(v))}
          aria-label="Line width"
        >
          {STROKE_WIDTHS.map((w) => (
            <ToggleGroupItem
              key={w}
              value={String(w)}
              aria-label={`${w} px`}
              className="w-10"
            >
              <span
                className="block w-5 rounded-full bg-foreground"
                style={{ height: w }}
              />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </PopoverContent>
    </Popover>
  )
}
