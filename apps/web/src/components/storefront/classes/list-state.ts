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
}

export type ListAction =
  | { type: "choose"; id: string; beside: boolean }
  | { type: "close" }
  | { type: "wanted"; quantity: number }
  | { type: "seats"; id: string; left: number }

export const INITIAL_LIST_STATE: ListState = { chosenId: null, wanted: 1, seats: {}, justFull: null }

export function listReducer(state: ListState, action: ListAction): ListState {
  switch (action.type) {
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
