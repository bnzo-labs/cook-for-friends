"use client"

import { useRef, useState } from "react"
import { cancelDessertOrder } from "./cancel"
import { ConfirmDialog } from "./ConfirmDialog"

type Kind = "cancel" | "refund" | "retry"

const labels = {
  en: {
    open: { cancel: "Cancel order and refund remaining balance", refund: "Refund remaining balance", retry: "Retry refund" },
    title: { cancel: "Cancel order", refund: "Refund order", retry: "Retry the refund for order" },
    confirm: {
      cancel: (a?: string) => a ? `Cancel order and refund ${a}` : "Cancel order",
      refund: (a?: string) => a ? `Refund ${a}` : "Refund",
      retry: (a?: string) => a ? `Retry refund of ${a}` : "Retry refund",
    },
    keep: { cancel: "Keep order", refund: "Don’t refund", retry: "Not now" },
    freed: "The order is cancelled and its time window is freed.",
    refunded: (amount: string) => `${amount} is refunded to the customer.`,
    refundedOrder: (amount: string) => `The remaining ${amount} is refunded and the order becomes refunded.`,
    retried: (amount: string) => `The refund of ${amount} is tried again. It is never paid twice.`,
    email: "The customer gets an email.",
    settled: "The order becomes refunded.",
    final: "This can’t be undone.",
    saving: "Working…", reload: "Reload", close: "Close",
    error: "Could not confirm the refund. Reload and try again.",
  },
  es: {
    open: { cancel: "Cancelar pedido y reembolsar el saldo pendiente", refund: "Reembolsar el saldo pendiente", retry: "Reintentar reembolso" },
    title: { cancel: "¿Cancelar el pedido", refund: "¿Reembolsar el pedido", retry: "¿Reintentar el reembolso del pedido" },
    confirm: {
      cancel: (a?: string) => a ? `Cancelar pedido y reembolsar ${a}` : "Cancelar pedido",
      refund: (a?: string) => a ? `Reembolsar ${a}` : "Reembolsar",
      retry: (a?: string) => a ? `Reintentar reembolso de ${a}` : "Reintentar reembolso",
    },
    keep: { cancel: "Mantener pedido", refund: "No reembolsar", retry: "Ahora no" },
    freed: "El pedido se cancela y se libera su franja horaria.",
    refunded: (amount: string) => `Se reembolsan ${amount} al cliente.`,
    refundedOrder: (amount: string) => `Se reembolsan los ${amount} restantes y el pedido pasa a reembolsado.`,
    retried: (amount: string) => `Se vuelve a intentar el reembolso de ${amount}. Nunca se paga dos veces.`,
    email: "El cliente recibe un correo.",
    settled: "El pedido pasa a reembolsado.",
    final: "No se puede deshacer.",
    saving: "Procesando…", reload: "Recargar", close: "Cerrar",
    error: "No se pudo confirmar el reembolso. Recarga la página e inténtalo de nuevo.",
  },
}

const money = (cents: number, lang: keyof typeof labels) =>
  new Intl.NumberFormat(lang === "en" ? "en-CA" : "es-419", { style: "currency", currency: "CAD", currencyDisplay: "narrowSymbol" }).format(cents / 100)

/** What the dialog says, from the order number and the balance still to refund (cents). */
export function describeRefund(kind: Kind, number: string, remaining: number, lang: keyof typeof labels) {
  const t = labels[lang]
  const amount = money(remaining, lang)
  const has = remaining > 0
  const title = `${t.title[kind]} ${number}?`
  const confirmLabel = t.confirm[kind](has ? amount : undefined)
  const lines = [
    ...(kind === "cancel" ? [t.freed] : []),
    ...(!has ? [] : kind === "cancel" ? [t.refunded(amount)] : kind === "refund" ? [t.refundedOrder(amount)] : [t.retried(amount)]),
    // A completed order with nothing left to refund sends no email.
    ...(kind === "refund" && !has ? [t.settled] : [t.email]),
    t.final,
  ]
  return { title, lines, confirmLabel, keepLabel: t.keep[kind] }
}

export function RefundButton({ id, number, retry, completed = false, remaining, lang }: {
  id: number; number: string; retry: boolean; completed?: boolean; remaining: number; lang: keyof typeof labels
}) {
  const busy = useRef(false)
  const opener = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle")
  const copy = labels[lang]
  const kind: Kind = retry ? "retry" : completed ? "refund" : "cancel"
  const text = describeRefund(kind, number, remaining, lang)

  async function confirmRefund() {
    if (busy.current) return
    busy.current = true
    setState("saving")
    try {
      // On success the page reloads and stays "saving" until it does.
      if (await cancelDessertOrder(id) === "done") return window.location.reload()
    } catch {
      // A network failure can occur after the refund was issued.
    }
    busy.current = false
    setState("failed")
  }
  function change(next: boolean) {
    if (next) setState("idle")
    setOpen(next)
  }
  return (
    <div>
      <button ref={opener} className="btn btn--style-secondary btn--size-medium" type="button" onClick={() => change(true)}>
        {copy.open[kind]}
      </button>
      {state === "failed" && !open && <p role="alert">{copy.error}</p>}
      <ConfirmDialog
        open={open} onOpenChange={change} tone="danger"
        title={text.title} lines={text.lines} confirmLabel={text.confirmLabel} keepLabel={text.keepLabel}
        pending={state === "saving"} pendingLabel={copy.saving}
        error={state === "failed" ? copy.error : null} reloadLabel={copy.reload} closeLabel={copy.close}
        onConfirm={confirmRefund} returnFocus={opener}
      />
    </div>
  )
}
