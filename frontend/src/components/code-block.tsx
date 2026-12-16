export function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto border bg-muted/50 p-3 font-mono text-xs leading-relaxed">
      <code>{children.trim()}</code>
    </pre>
  )
}
