"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"

type Pending = { kind: "link"; href: string } | { kind: "pop"; back: boolean }
type Nav = { navigation?: { currentEntry?: { index: number } } }
const entryIndex = () => (window as unknown as Nav).navigation?.currentEntry?.index

/**
 * With something typed, every way out in this tab asks first: any link, and Back or Forward.
 * Ctrl, Cmd, Shift and middle clicks open another tab and don't ask. `leaving` turns the guard off
 * for a save that worked. The browser's own prompt covers a reload or a closed tab.
 */
export function useLeaveGuard(dirty: boolean) {
  const router = useRouter()
  const leaving = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const pending = useRef<Pending | null>(null)
  const discarding = useRef(false)
  const swallow = useRef(false)

  useEffect(() => {
    if (!dirty) return
    const start = entryIndex()
    const ask = (next: Pending) => {
      pending.current = next
      if (!dialog.current?.open) dialog.current?.showModal()
    }
    const onClick = (e: MouseEvent) => {
      if (leaving.current || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!a || a.closest("dialog")) return
      if ((a.target && a.target !== "_self") || a.hasAttribute("download") || a.origin !== location.origin) return
      if (a.pathname + a.search === location.pathname + location.search) return
      e.preventDefault()
      e.stopPropagation()
      ask({ kind: "link", href: a.pathname + a.search + a.hash })
    }
    const onPop = (e: PopStateEvent) => {
      if (leaving.current) return
      e.stopImmediatePropagation()
      if (swallow.current) { swallow.current = false; return }
      const now = entryIndex()
      ask({ kind: "pop", back: start === undefined || now === undefined ? true : now < start })
    }
    const warn = (e: BeforeUnloadEvent) => { if (!leaving.current) e.preventDefault() }
    document.addEventListener("click", onClick, true)
    window.addEventListener("popstate", onPop, true)
    window.addEventListener("beforeunload", warn)
    return () => {
      document.removeEventListener("click", onClick, true)
      window.removeEventListener("popstate", onPop, true)
      window.removeEventListener("beforeunload", warn)
    }
  }, [dirty, leaving])

  /** Any way the dialog closes except Discard keeps the form. A refused Back or Forward is undone. */
  function onClose() {
    if (discarding.current) return
    const next = pending.current
    pending.current = null
    if (next?.kind === "pop") {
      swallow.current = true
      setTimeout(() => { swallow.current = false }, 1000)
      history.go(next.back ? 1 : -1)
    }
  }

  function discard() {
    const next = pending.current
    discarding.current = true
    leaving.current = true
    dialog.current?.close()
    pending.current = null
    if (next?.kind === "link") router.push(next.href, { scroll: false })
    // The browser already moved. Hand the event to the router, which was kept from seeing it.
    else if (next) window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }))
  }

  /** Call just before leaving on purpose, after a save that worked. */
  const leave = () => { leaving.current = true }

  return { dialog, leave, onClose, discard }
}
