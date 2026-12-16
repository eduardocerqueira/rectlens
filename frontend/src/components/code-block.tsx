import { RiCheckLine, RiFileCopyLine } from "@remixicon/react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

/** Clipboard API where available (secure contexts), else the old copy command. */
async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const area = document.createElement("textarea")
  area.value = text
  area.setAttribute("readonly", "")
  area.style.position = "fixed"
  area.style.opacity = "0"
  document.body.append(area)
  area.select()
  const ok = document.execCommand("copy")
  area.remove()
  if (!ok) throw new Error("copy failed")
}

/** A code block with a copy button; `label` says what the code does. */
export function CodeBlock({
  children,
  label,
}: {
  children: string
  label?: string
}) {
  const code = children.trim()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(t)
  }, [copied])

  async function copy() {
    try {
      await copyText(code)
      setCopied(true)
    } catch {
      toast.error("Could not copy to the clipboard")
    }
  }

  return (
    <figure className="flex flex-col gap-1">
      {label && (
        <figcaption className="text-xs text-muted-foreground">
          {label}
        </figcaption>
      )}
      <div className="relative">
        <pre className="overflow-x-auto border bg-muted/50 p-3 pr-11 font-mono text-xs leading-relaxed">
          <code>{code}</code>
        </pre>
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute top-1.5 right-1.5 bg-background/80 text-muted-foreground hover:text-foreground"
          aria-label={copied ? "Copied" : "Copy command"}
          title={copied ? "Copied" : "Copy"}
          onClick={copy}
        >
          {copied ? (
            <RiCheckLine className="text-emerald-600" />
          ) : (
            <RiFileCopyLine />
          )}
        </Button>
      </div>
    </figure>
  )
}
