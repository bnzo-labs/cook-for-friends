"use client"

import { useRef, useState } from "react"
import { ConfirmDialog } from "./ConfirmDialog"

/** Texts of the hand-over dialog. Present only for actions that ask first. */
export type AdvanceConfirm = {
  title: string; lines: string[]; confirm: string; keep: string; close: string
}

type Props = {
  id: number; next: "ready" | "completed"; label: string; confirm?: AdvanceConfirm; error: string; reload: string; saving: string
}

export function Advance({ id, next, label, confirm, error, reload, saving }: Props) {
  const busy = useRef(false)
  const opener = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle")
  async function advance() {
    if (busy.current) return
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
    busy.current = false
    setState("failed")
  }
  function change(value: boolean) {
    if (value) setState("idle")
    setOpen(value)
  }
  const dialog = confirm && <ConfirmDialog
    open={open} onOpenChange={change} tone="neutral"
    title={confirm.title} lines={confirm.lines} confirmLabel={confirm.confirm} keepLabel={confirm.keep}
    pending={state === "saving"} pendingLabel={saving} error={state === "failed" ? error : null}
    reloadLabel={reload} closeLabel={confirm.close} onConfirm={advance} returnFocus={opener}
  />
  // One tree for every state, so the dialog is never remounted. After a failure the opener is
  // replaced by the message and Reload; focus returns to Reload then.
  const failedClosed = state === "failed" && !open
  return <>
    {failedClosed ? <>
      <p role="alert">{error}</p>
      <button ref={opener} onClick={() => window.location.reload()}>{reload}</button>
    </> : (
      <button ref={opener} disabled={state === "saving" && !confirm} onClick={confirm ? () => change(true) : advance}>
        {state === "saving" && !confirm ? saving : label}
      </button>
    )}
    {dialog}
  </>
}

export function Print({ label }: { label: string }) {
  return <button onClick={() => window.print()}>{label}</button>
}
