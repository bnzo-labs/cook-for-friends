"use client"

import { useState, useTransition } from "react"
import { cancelDessertOrder } from "./cancel"

const labels = {
  en: {
    cancel: "Cancel order and refund remaining balance", refund: "Refund remaining balance", retry: "Retry refund",
    error: "Could not confirm the refund. Reload and try again.",
  },
  es: {
    cancel: "Cancelar pedido y reembolsar el saldo pendiente", refund: "Reembolsar el saldo pendiente", retry: "Reintentar reembolso",
    error: "No se pudo confirmar el reembolso. Recarga la página e inténtalo de nuevo.",
  },
}

export function RefundButton({ id, number, retry, completed = false, lang }: {
  id: number; number: string; retry: boolean; completed?: boolean; lang: keyof typeof labels
}) {
  const [pending, start] = useTransition()
  const [failed, setFailed] = useState(false)
  const copy = labels[lang]
  const label = retry ? copy.retry : completed ? copy.refund : copy.cancel
  function confirmRefund() {
    if (!window.confirm(`${label} · ${number}?`)) return
    setFailed(false)
    start(async () => {
      try {
        if (await cancelDessertOrder(id) === "done") return window.location.reload()
      } catch {
        // A network failure can occur after the refund was issued.
      }
      setFailed(true)
    })
  }
  return (
    <div>
      <button className="btn btn--style-secondary btn--size-medium" type="button" disabled={pending} onClick={confirmRefund}>
        {label}{pending && "…"}
      </button>
      {failed && <p role="alert">{copy.error}</p>}
    </div>
  )
}
