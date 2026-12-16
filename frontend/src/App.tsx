import { Route, Routes } from "react-router"

import { AppHeader } from "@/components/layout/app-header"
import { CanvasPage } from "@/pages/canvas-page"
import { HelpPage } from "@/pages/help-page"
import { MonitoringPage } from "@/pages/monitoring-page"

export function App() {
  return (
    <div className="flex h-svh flex-col">
      <AppHeader />
      <main className="flex min-h-0 flex-1 flex-col">
        <Routes>
          <Route path="/" element={<CanvasPage />} />
          <Route path="/monitoring" element={<MonitoringPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="*" element={<CanvasPage />} />
        </Routes>
      </main>
    </div>
  )
}

export default App
