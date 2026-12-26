"use client"

import { useSyncExternalStore } from "react"
import { parseStoredCart, serializeCart, type Cart } from "./cart"

/** Browser storage for the dessert cart. The class cart (`/cart`) is separate and uses no storage. */
export const CART_STORAGE_KEY = "cff.dessert-cart.v1"

const EMPTY: Cart = []
const listeners = new Set<() => void>()
// Used when the browser refuses storage (private mode, quota): the cart then lives until reload.
let memory: string | null = null
let cached: { raw: string | null; cart: Cart } = { raw: null, cart: EMPTY }

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(CART_STORAGE_KEY) ?? memory
  } catch {
    return memory
  }
}

function getSnapshot(): Cart {
  const raw = readRaw()
  // Same text, same array: useSyncExternalStore needs a stable snapshot.
  if (raw !== cached.raw) cached = { raw, cart: parseStoredCart(raw) }
  return cached.cart
}

const getServerSnapshot = (): Cart => EMPTY

function emit() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CART_STORAGE_KEY) listener()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

export function readCart(): Cart {
  return getSnapshot()
}

export function writeCart(cart: Cart) {
  const raw = cart.length ? serializeCart(cart) : null
  try {
    if (raw) window.localStorage.setItem(CART_STORAGE_KEY, raw)
    else window.localStorage.removeItem(CART_STORAGE_KEY)
    memory = null
  } catch {
    // Storage is unavailable: keep an in-memory copy for this visit.
    memory = raw
  }
  emit()
}

/** The stored cart. Empty on the server and during hydration, then the real one. */
export function useDessertCart(): Cart {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
