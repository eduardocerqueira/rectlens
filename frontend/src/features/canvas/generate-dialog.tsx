import { RiMagicLine } from "@remixicon/react"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { api, unwrap, type RectangleIn, type Scenario } from "@/lib/api"

const SCENARIOS: { value: Scenario; label: string }[] = [
  { value: "mixed", label: "Mixed (containment, intersection, adjacency)" },
  { value: "random", label: "Random" },
  { value: "containment", label: "Containment chain" },
  { value: "intersection", label: "Intersection chain" },
  { value: "adjacency", label: "Adjacency chain" },
]

/** "Generate N rectangles" form; rectangles come from the API generator. */
export function GenerateDialog({
  onGenerated,
}: {
  onGenerated: (rects: RectangleIn[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState(6)
  const [scenario, setScenario] = useState<Scenario>("mixed")
  const [seed, setSeed] = useState("")

  const generate = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST("/api/v1/rectangles/generate", {
          body: {
            count,
            scenario,
            seed: seed === "" ? null : Number(seed),
          },
        })
      ),
    onSuccess: (data) => {
      onGenerated(data.rectangles)
      setOpen(false)
    },
    onError: (e) => toast.error(`Generate failed: ${e.message}`),
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <RiMagicLine data-icon="inline-start" /> Generate
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Generate rectangles</DialogTitle>
          <DialogDescription>
            Ask the API to create rectangles for a scenario. They are added next
            to the current ones and analysed right away.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            generate.mutate()
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="gen-count">How many (1–100)</FieldLabel>
              <Input
                id="gen-count"
                type="number"
                min={1}
                max={100}
                required
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="gen-scenario">Scenario</FieldLabel>
              <Select
                value={scenario}
                onValueChange={(v) => setScenario(v as Scenario)}
              >
                <SelectTrigger id="gen-scenario" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCENARIOS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="gen-seed">Seed (optional)</FieldLabel>
              <Input
                id="gen-seed"
                type="number"
                placeholder="random"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
              />
            </Field>
          </FieldGroup>
          <DialogFooter className="mt-6">
            <Button type="submit" disabled={generate.isPending}>
              Generate
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
