/**
 * Pure state rules of the booking form, shared by the sheet beside the class list,
 * the class page and the booking page. No React, no network.
 */
import { clampQuantity } from "./booking-validation"

/** Never more than this many places in one booking, whatever the site settings say. */
export const HARD_MAX_SEATS = 10

/** Most places one booking can hold: the setting, capped at 10, and never above the places left. */
export function placesLimit(maxSeatsPerPurchase: number, seatsLeft: number): number {
  const setting = Math.min(HARD_MAX_SEATS, Math.max(1, Math.floor(Number.isFinite(maxSeatsPerPurchase) ? maxSeatsPerPurchase : 1)))
  return Math.max(0, Math.min(setting, Math.floor(seatsLeft)))
}

/** The numbers shown as places to choose: 1 to `limit`. At least one, so the picker never vanishes. */
export function seatNumbers(limit: number): number[] {
  return Array.from({ length: Math.max(1, limit) }, (_, i) => i + 1)
}

export function lineTotalCents(unitCents: number, quantity: number): number {
  return Math.max(0, Math.round(unitCents)) * Math.max(0, Math.floor(quantity))
}

export function formatCents(cents: number, currencyLocale: string): string {
  return new Intl.NumberFormat(currencyLocale, { style: "currency", currency: "CAD" }).format(cents / 100)
}

/** Seats shown in the picker for the current choice: the guests count is quantity - 1. */
export function guestCountFor(quantity: number): number {
  return Math.max(0, quantity - 1)
}

export interface SeatState {
  /** Most places that can be chosen now. */
  maxQty: number
  quantity: number
  soldOut: boolean
}

export type AvailabilityNotice = { kind: "sold_out" } | { kind: "seats_left"; count: number }

/**
 * What the form does with the places-left number the checkout answered with.
 * `available` null (not given) counts as none left.
 */
export function applyAvailability(
  state: SeatState,
  available: number | null,
): { state: SeatState; notice: AvailabilityNotice } {
  const left = Math.max(0, available ?? 0)
  if (left <= 0) {
    return { state: { ...state, maxQty: 0, soldOut: true }, notice: { kind: "sold_out" } }
  }
  return {
    // Never above the limit the form started with: the answer can only lower it.
    state: {
      ...state,
      maxQty: Math.min(state.maxQty, left),
      quantity: clampQuantity(state.quantity, Math.min(state.maxQty, left)),
    },
    notice: { kind: "seats_left", count: left },
  }
}

/** The email shown only from two places; a hidden value is never sent or checked. */
export function effectiveBuyerEmail(quantity: number, typed: string): string {
  return quantity > 1 ? typed : ""
}

/** The one-line "when" in words, joined from day and time. Empty parts are dropped. */
export function joinWhen(day: string, time: string): string {
  return [day, time].filter((part) => part.trim().length > 0).join(", ")
}
