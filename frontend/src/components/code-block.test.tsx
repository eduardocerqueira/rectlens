import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { CodeBlock } from "./code-block"

describe("CodeBlock", () => {
  it("copies the command without surrounding blank lines", async () => {
    const user = userEvent.setup()
    render(
      <CodeBlock label="Show the version">{"\n  rectlens info\n"}</CodeBlock>
    )

    expect(screen.getByText("Show the version")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Copy command" }))

    expect(await navigator.clipboard.readText()).toBe("rectlens info")
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument()
  })
})
