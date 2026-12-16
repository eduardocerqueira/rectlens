/**
 * Records the UI demos as WebM, one per scenario, into the folder given as the first
 * argument. `scripts/demo.sh` starts the API, runs this, and converts the videos to GIF.
 *
 * Every caption that states a relation is checked against the results panel first, so a
 * demo cannot show a claim the engine did not make.
 */
import { mkdir, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { chromium, type Browser, type Locator, type Page } from "playwright"

const BASE = process.env.DEMO_URL ?? "http://127.0.0.1:8790"
const OUT = process.argv[2] ?? "demo-videos"
const SIZE = { width: 1280, height: 800 }

/** A visible cursor and a caption box: headless video shows neither by default. */
const OVERLAY = `
addEventListener("DOMContentLoaded", () => {
  const cursor = document.createElement("div")
  Object.assign(cursor.style, {
    position: "fixed", left: "0", top: "0", width: "20px", height: "20px",
    margin: "-10px 0 0 -10px", borderRadius: "50%", pointerEvents: "none",
    background: "rgba(37,125,224,.30)", border: "2px solid #257de0", zIndex: "2147483647",
  })
  addEventListener("mousemove", (e) => { cursor.style.translate = e.clientX + "px " + e.clientY + "px" }, true)
  addEventListener("mousedown", () => { cursor.style.scale = "0.7" }, true)
  addEventListener("mouseup", () => { cursor.style.scale = "1" }, true)
  const caption = document.createElement("div")
  caption.id = "demo-caption"
  Object.assign(caption.style, {
    position: "fixed", left: "50%", bottom: "28px", translate: "-50% 0", maxWidth: "80%",
    padding: "10px 18px", borderRadius: "10px", background: "rgba(20,20,20,.88)", color: "#fff",
    font: "600 16px 'Nunito Sans Variable', system-ui, sans-serif", pointerEvents: "none",
    zIndex: "2147483647", opacity: "0", transition: "opacity 200ms",
  })
  document.body.append(cursor, caption)
})`

type Demo = { name: string; run: (page: Page) => Promise<void> }

async function caption(page: Page, text: string, hold = 1800) {
  await page.evaluate((t) => {
    const el = document.getElementById("demo-caption")
    if (el) {
      el.textContent = t
      el.style.opacity = t ? "1" : "0"
    }
  }, text)
  await page.waitForTimeout(hold)
}

/** Smooth pointer travel so viewers can follow it. */
async function glide(page: Page, x: number, y: number) {
  await page.mouse.move(x, y, { steps: 25 })
}

async function drag(page: Page, from: Point, to: Point) {
  await glide(page, from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 30 })
  await page.mouse.up()
}

type Point = { x: number; y: number }
type Box = { x: number; y: number; width: number; height: number }

async function boxOf(page: Page, label: string): Promise<Box> {
  const box = await page.getByLabel(`Rectangle ${label}`).boundingBox()
  if (!box) throw new Error(`rectangle ${label} is not on screen`)
  return box
}

const center = (b: Box): Point => ({
  x: b.x + b.width / 2,
  y: b.y + b.height / 2,
})
const xy = (p: Point): [number, number] => [p.x, p.y]

/** Waits for auto-analysis, then fails the run if the panel does not show `expected`. */
async function expectPair(page: Page, expected: string[]) {
  await page.waitForTimeout(900)
  const text = (
    await page.getByRole("tabpanel").first().innerText()
  ).toLowerCase()
  const missing = expected.filter((e) => !text.includes(e.toLowerCase()))
  if (missing.length)
    throw new Error(`panel lacks ${missing.join(", ")}:\n${text}`)
}

async function draw(page: Page, from: Point, to: Point) {
  await page.keyboard.press("r")
  const layer = await page.getByTestId("draw-layer").boundingBox()
  if (!layer) throw new Error("draw layer missing")
  await drag(
    page,
    { x: layer.x + from.x, y: layer.y + from.y },
    { x: layer.x + to.x, y: layer.y + to.y }
  )
}

const canvas: Demo = {
  name: "canvas",
  async run(page) {
    await caption(page, "rectlens: every pair of rectangles, classified", 2200)
    await caption(page, "Generate a mixed scene from the API…", 600)
    const generate = page.getByRole("button", { name: "Generate" })
    await glide(page, ...xy(center((await generate.boundingBox())!)))
    await generate.click()
    await page.getByLabel("Seed (optional)").fill("4")
    await page.waitForTimeout(500)
    await page
      .getByRole("button", { name: "Generate", exact: true })
      .last()
      .click()
    await page.waitForTimeout(1200)
    await caption(
      page,
      "…and every pair is classified, with crossing points and shared sides",
      3200
    )
    await caption(page, "Draw your own with the R tool", 400)
    await draw(page, { x: 120, y: 470 }, { x: 330, y: 620 })
    await caption(
      page,
      "The new rectangle is classified against all the others",
      2600
    )
    await caption(
      page,
      "Select a rectangle to colour its partners by relation",
      400
    )
    const tab = page.getByRole("tab", { name: "Rectangles" })
    await glide(page, ...xy(center((await tab.boundingBox())!)))
    await tab.click()
    const r1 = page.getByRole("button", { name: /^R1/ })
    await glide(page, ...xy(center((await r1.boundingBox())!)))
    await r1.click()
    await page.waitForTimeout(3000)
    await caption(page, "")
  },
}

const moves: Demo = {
  name: "drag",
  async run(page) {
    await caption(page, "Draw A, then a smaller B", 400)
    await draw(page, { x: 200, y: 150 }, { x: 500, y: 450 })
    await draw(page, { x: 650, y: 250 }, { x: 750, y: 350 })
    await expectPair(page, ["separate"])
    await caption(page, "Apart: separate", 1600)

    const a = await boxOf(page, "R1")
    const step = async (target: Point, text: string, expected: string[]) => {
      await drag(page, center(await boxOf(page, "R2")), target)
      await expectPair(page, expected)
      await caption(page, text, 2400)
    }
    const b = await boxOf(page, "R2")
    const inner = { x: a.x + a.width / 2, y: a.y + a.height / 2 }
    await step(inner, "Inside: R1 contains R2", ["containment"])
    await step(
      { x: a.x + a.width - b.width / 2, y: inner.y },
      "Touching the right side from inside: containment and adjacency (sub-line)",
      ["containment", "sub-line"]
    )
    await step(
      { x: a.x + a.width, y: inner.y },
      "Across the edge: intersection, with its two crossing points",
      ["intersection"]
    )
    await step(
      { x: a.x + a.width + b.width / 2, y: inner.y },
      "Outside, touching: adjacency (sub-line)",
      ["adjacency", "sub-line"]
    )
    await step(
      { x: a.x + a.width + b.width / 2, y: a.y + a.height },
      "Slid down past the corner: partial adjacency",
      ["partial"]
    )
    await caption(page, "")
  },
}

const monitoring: Demo = {
  name: "monitoring",
  async run(page) {
    await page.goto(`${BASE}/monitoring`)
    await page.getByText("API calls over time").waitFor()
    await caption(
      page,
      "Monitoring: everything the API served, by client",
      2600
    )
    await caption(
      page,
      "UI, CLI, MCP and A2A calls; relations found; agent calls",
      2600
    )
    // A few CLI-tagged calls while Live is on: the dashboard refreshes by itself.
    await caption(page, "Live: new calls appear within seconds", 300)
    for (let i = 0; i < 6; i++)
      await fetch(`${BASE}/api/v1/analyze`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-rectlens-client": "cli",
        },
        body: JSON.stringify({
          a: { x: 0, y: 0, width: 10, height: 10 },
          b: { x: 10, y: i, width: 5, height: 5 },
        }),
      })
    await page.waitForTimeout(5500)
    for (const [tab, text] of [
      ["API calls", "Every call, with client, status and latency"],
      [
        "Agents",
        "MCP tool calls and A2A messages (and LLM runs in advanced mode)",
      ],
      ["Logs", "Log records at the current level"],
    ] as const) {
      const trigger = page.getByRole("tab", { name: tab })
      await glide(page, ...xy(center((await trigger.boundingBox())!)))
      await trigger.click()
      await caption(page, text, 2400)
    }
    const exportLink = page.getByRole("link", { name: /Export CSV/ })
    await glide(page, ...xy(center((await exportLink.boundingBox())!)))
    await caption(page, "Filter any table and export it as CSV", 2400)
    await caption(page, "")
  },
}

/** Waiting periods, in seconds from the start of the video, that the GIF leaves out. */
const cuts: Record<string, [number, number][]> = {}
let videoStart = 0
let current = ""

/**
 * Waits for an LLM answer: until `done` appears in the panel, failing on an error
 * message. The middle of the wait is cut from the GIF; a second at each end stays,
 * so the spinner is still seen.
 */
async function waitForLLM(page: Page, panel: string, done: RegExp) {
  const start = (Date.now() - videoStart) / 1000
  const tab = page.getByRole("tabpanel", { name: panel })
  for (let waited = 0; ; waited += 500) {
    const text = await tab.innerText()
    if (done.test(text)) break
    if ((await tab.locator(".text-destructive").count()) > 0)
      throw new Error(`${panel} failed:\n${text}`)
    if (waited > 180_000) throw new Error(`${panel}: no answer in 3 minutes`)
    await page.waitForTimeout(500)
  }
  const end = (Date.now() - videoStart) / 1000
  if (end - start > 3) (cuts[current] ??= []).push([start + 1, end - 1])
  await page.waitForTimeout(600)
}

async function click(page: Page, target: Locator) {
  await glide(page, ...xy(center((await target.boundingBox())!)))
  await target.click()
}

/**
 * Vision and chat with a real model. It runs only when the API has a server-side
 * key (scripts/demo.sh passes ANTHROPIC_API_KEY), so no key is typed on screen.
 */
const advanced: Demo = {
  name: "advanced",
  async run(page) {
    await caption(page, "Advanced mode: an LLM, checked by the engine", 2400)

    await caption(page, "Chat: ask for a scene in plain English", 400)
    await click(page, page.getByRole("tab", { name: "Chat" }))
    await page.waitForTimeout(600)
    const prompt = page.getByRole("button", {
      name: "Build a scene with containment, intersection and adjacency at once",
    })
    await click(page, prompt)
    await caption(
      page,
      "The model plans the layout and checks it with the engine…",
      0
    )
    await waitForLLM(page, "Chat", /2 messages/)
    const drawn = await page.locator(".react-flow__node").count()
    if (drawn < 2) throw new Error(`chat drew ${drawn} rectangles`)
    // The model picks the coordinates: bring them all into view, once the
    // canvas has measured the new rectangles.
    await page.waitForTimeout(800)
    await click(
      page,
      page.getByRole("button", { name: "Fit view", exact: true })
    )
    await caption(page, `…and its ${drawn} rectangles land on the canvas`, 3200)

    await caption(page, "The engine classifies every pair, as always", 400)
    await click(page, page.getByRole("tab", { name: "Engine" }))
    await page.waitForTimeout(2600)

    await caption(
      page,
      "Vision: the model sees only a picture of the canvas",
      400
    )
    await click(page, page.getByRole("tab", { name: "Vision" }))
    await page.waitForTimeout(500)
    await click(page, page.getByRole("button", { name: /Vision check/ }))
    await caption(page, "It classifies every pair from the image…", 0)
    await waitForLLM(page, "Vision", /pairs agree/)
    const vision = await page
      .getByRole("tabpanel", { name: "Vision" })
      .innerText()
    const agree = vision.match(/(\d+)\/(\d+) pairs agree/)
    if (!agree) throw new Error(`no agreement score:\n${vision}`)
    await caption(
      page,
      `…and the engine grades it: ${agree[1]} of ${agree[2]} pairs agree`,
      3600
    )

    await caption(page, "Ask the chat to explain a relation", 400)
    await click(page, page.getByRole("tab", { name: "Chat" }))
    const box = page.getByLabel("Message")
    await click(page, box)
    await box.pressSequentially("Explain how R1 and R2 relate", { delay: 45 })
    await box.press("Enter")
    await caption(page, "", 0)
    await waitForLLM(page, "Chat", /4 messages/)
    await caption(
      page,
      "Its tools give it the engine's classification of the scene",
      4200
    )
    await caption(page, "")
  },
}

async function record(browser: Browser, demo: Demo) {
  const dir = join(OUT, demo.name)
  const context = await browser.newContext({
    viewport: SIZE,
    recordVideo: { dir, size: SIZE },
    colorScheme: "light",
  })
  await context.addInitScript({ content: OVERLAY })
  if (demo === advanced)
    // Advanced mode with the server's key: nothing secret in the browser.
    await context.addInitScript(() =>
      localStorage.setItem(
        "rectlens.llm",
        JSON.stringify({ mode: "advanced", vendor: "anthropic" })
      )
    )
  const page = await context.newPage()
  videoStart = Date.now()
  current = demo.name
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  await page.goto(BASE)
  await page.waitForTimeout(800)
  await demo.run(page)
  const video = page.video()
  await context.close()
  if (errors.length) throw new Error(`${demo.name}: ${errors.join("; ")}`)
  await rename(await video!.path(), join(OUT, `${demo.name}.webm`))
  if (cuts[demo.name])
    await writeFile(
      join(OUT, `${demo.name}.cuts.json`),
      JSON.stringify(cuts[demo.name])
    )
  console.log(`recorded ${demo.name}`)
}

await mkdir(OUT, { recursive: true })
const browser = await chromium.launch()
try {
  // DEMOS=advanced,canvas records only those; the advanced one needs a key.
  const wanted = process.env.DEMOS?.split(",").filter(Boolean)
  const all = [canvas, moves, monitoring, advanced]
  for (const demo of all) {
    if (
      wanted
        ? !wanted.includes(demo.name)
        : demo === advanced && !process.env.DEMO_ADVANCED
    )
      continue
    await record(browser, demo)
  }
} finally {
  await browser.close()
}
