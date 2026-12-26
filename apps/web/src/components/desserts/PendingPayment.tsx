"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"

/** How often the page asks the server again, and for how long (about a minute). */
export const POLL_MS = 4000
export const POLL_MAX = 15

/**
 * Shown while the order is still `pending`: the payment event can arrive after the customer.
 * Reloads the server data a limited number of times, then says what to do. When the order
 * changes, the server page stops rendering this component.
 */
export function PendingPayment({ contactEmail, pollMs = POLL_MS }: { contactEmail: string | null; pollMs?: number }) {
  const t = useTranslations("storefront.desserts")
  const router = useRouter()
  const [ticks, setTicks] = useState(0)
  const refresh = useRef(router.refresh)
  const slow = ticks >= POLL_MAX

  useEffect(() => {
    if (slow) return
    const id = window.setTimeout(() => {
      refresh.current()
      setTicks((n) => n + 1)
    }, pollMs)
    return () => window.clearTimeout(id)
  }, [ticks, slow, pollMs])

  return (
    <div role="status" data-confirmation-pending={slow ? "slow" : "waiting"} className="flex flex-col gap-2">
      <p className="text-lg text-fg">{t("cf_pending_body")}</p>
      {slow ? (
        <>
          <p className="text-fg">{t("cf_pending_slow")}</p>
          {contactEmail ? (
            <p className="text-fg">
              {t("cf_contact", { email: "" })}
              <a className="font-medium text-primary underline underline-offset-4" href={`mailto:${contactEmail}`}>
                {contactEmail}
              </a>
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
