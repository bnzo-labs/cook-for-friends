"use client"

import { useRef, useState } from "react"

type Props = {
  id: number; next: "ready" | "completed"; label: string; confirm?: string; error: string; reload: string; saving: string
}

export function Advance({ id, next, label, confirm, error, reload, saving }: Props) {
  const busy = useRef(false)
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle")
  async function advance() {
    if (busy.current) return
    if (confirm && !window.confirm(confirm)) return
    busy.current = true
    setState("saving")
    try {
      const result = await fetch("/api/dessert-orders/" + id, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      })
      if (result.ok && (await result.json()).doc?.status === next) {
        window.location.reload()
        return
      }
    } catch {
      // A lost response can follow a committed update. Require a fresh snapshot.
    }
    setState("failed")
  }
  if (state === "failed") return <>
    <p role="alert">{error}</p>
    <button onClick={() => window.location.reload()}>{reload}</button>
  </>
  return <button disabled={state === "saving"} onClick={advance}>{state === "saving" ? saving : label}</button>
}

export function Print({ label }: { label: string }) {
  return <button onClick={() => window.print()}>{label}</button>
}
