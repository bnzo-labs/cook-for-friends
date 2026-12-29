import type { ClassRowData } from "./class-rows"

/** What the class list remembers while the page is open. */
export interface ListState {
  /** The class whose sheet is open. */
  chosenId: string | null
  /** Places asked for, kept from one class to the next. */
  wanted: number
  /** Places left, where checkout answered with fewer than the page was rendered with. */
  seats: Record<string, number>
  /** The class that checkout just said is full. */
  justFull: string | null
  /** A checkout request is on its way: the list keeps still until it answers. */
  busy: boolean
}

export type ListAction =
  | { type: "choose"; id: string; beside: boolean }
  | { type: "close" }
  | { type: "wanted"; quantity: number }
  | { type: "seats"; id: string; left: number }
  | { type: "busy"; busy: boolean }

export const INITIAL_LIST_STATE: ListState = { chosenId: null, wanted: 1, seats: {}, justFull: null, busy: false }

export function listReducer(state: ListState, action: ListAction): ListState {
  // While a checkout is being sent, choosing another class or closing would let its answer land on the wrong class.
  if (state.busy && (action.type === "choose" || action.type === "close")) return state
  switch (action.type) {
    case "busy":
      return state.busy === action.busy ? state : { ...state, busy: action.busy }
    case "choose":
      // Beside the list a second tap on the open row keeps it open; under the row it closes it.
      if (state.chosenId === action.id) {
        return action.beside ? state : { ...state, chosenId: null, justFull: null }
      }
      return { ...state, chosenId: action.id, justFull: null }
    case "close":
      return { ...state, chosenId: null, justFull: null }
    case "wanted":
      return { ...state, wanted: Math.max(1, Math.floor(action.quantity)) }
    case "seats": {
      const left = Math.max(0, Math.floor(action.left))
      return {
        ...state,
        seats: { ...state.seats, [action.id]: left },
        justFull: left === 0 ? action.id : state.justFull,
      }
    }
  }
}

/** The rows with the places left as the page knows them now: never more than the page was rendered with. */
export function liveRows(rows: ClassRowData[], seats: Record<string, number>): ClassRowData[] {
  return rows.map((row) => {
    const known = seats[row.sessionId]
    return known === undefined ? row : { ...row, seatsLeft: Math.min(row.seatsLeft, known) }
  })
}

/** Where the open sheet touches the ends of the list: its corner is square there. */
export function sheetEdge(rows: ClassRowData[], id: string | null): "top" | "bottom" | undefined {
  if (!id) return undefined
  if (rows[0]?.sessionId === id) return "top"
  if (rows.at(-1)?.sessionId === id) return "bottom"
  return undefined
}
