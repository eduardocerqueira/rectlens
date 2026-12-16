import {
  RiBookOpenLine,
  RiCodeSSlashLine,
  RiGithubLine,
  RiMoonLine,
  RiShapesLine,
  RiSunLine,
  RiVideoLine,
} from "@remixicon/react"
import { useQuery } from "@tanstack/react-query"
import { NavLink } from "react-router"

import { useTheme } from "@/components/theme-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { api, unwrap } from "@/lib/api"
import { DEMOS_URL, DOCS_URL, REPO_URL, SWAGGER_URL } from "@/lib/links"
import { cn } from "@/lib/utils"
import { SettingsSheet } from "./settings-sheet"

const NAV = [
  { to: "/", label: "Canvas" },
  { to: "/monitoring", label: "Monitoring" },
  { to: "/help", label: "Help" },
]

const EXTERNAL = [
  { href: SWAGGER_URL, label: "API docs (Swagger)", icon: RiCodeSSlashLine },
  { href: DOCS_URL, label: "Documentation", icon: RiBookOpenLine },
  { href: DEMOS_URL, label: "Demo videos", icon: RiVideoLine },
  { href: REPO_URL, label: "GitHub repository", icon: RiGithubLine },
]

export function AppHeader() {
  const { theme, setTheme } = useTheme()
  const info = useQuery({
    queryKey: ["info"],
    queryFn: async () => unwrap(await api.GET("/api/v1/info")),
    staleTime: Infinity,
  })
  const dark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)

  return (
    <header className="flex h-12 shrink-0 items-center gap-4 border-b px-3">
      <NavLink
        to="/"
        className="flex items-center gap-2 font-heading font-bold"
      >
        <RiShapesLine className="size-5 text-primary" /> rectlens
      </NavLink>
      {info.data && <Badge variant="outline">v{info.data.version}</Badge>}
      <nav className="flex items-center gap-1 text-sm">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end
            className={({ isActive }) =>
              cn(
                "px-2 py-1 text-muted-foreground hover:text-foreground",
                isActive && "font-semibold text-foreground"
              )
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-0.5">
        {EXTERNAL.map(({ href, label, icon: Icon }) => (
          <Tooltip key={label}>
            <TooltipTrigger asChild>
              <Button size="icon-sm" variant="ghost" asChild>
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={label}
                >
                  <Icon />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        ))}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Toggle theme"
          onClick={() => setTheme(dark ? "light" : "dark")}
        >
          {dark ? <RiSunLine /> : <RiMoonLine />}
        </Button>
        <SettingsSheet />
      </div>
    </header>
  )
}
