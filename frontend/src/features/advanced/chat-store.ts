import { useSyncExternalStore } from "react"

import type { Schemas } from "@/lib/api"

export type Action = Schemas["ChatResult"]["actions"][number]
export type Message = {
  role: "user" | "assistant"
  content: string
  actions?: Action[]
}

export type ChatState = {
  messages: Message[]
  /** Text typed but not sent yet. */
  draft: string
  /** A request is on its way, possibly started before a page switch. */
  pending: boolean
}

const EMPTY: ChatState = { messages: [], draft: "", pending: false }

// Kept in memory, like the scene: it survives tab and page switches and is
// gone after a reload. Only New chat empties it.
let state: ChatState = EMPTY
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function updateChat(
  change: Partial<ChatState> | ((s: ChatState) => Partial<ChatState>)
): void {
  state = {
    ...state,
    ...(typeof change === "function" ? change(state) : change),
  }
  listeners.forEach((l) => l())
}

export function resetChat(): void {
  state = EMPTY
  listeners.forEach((l) => l())
}

export function getChat(): ChatState {
  return state
}

export function useChat(): ChatState {
  return useSyncExternalStore(subscribe, getChat)
}
