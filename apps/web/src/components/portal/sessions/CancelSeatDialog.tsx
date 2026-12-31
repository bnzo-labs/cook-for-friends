"use client"

import { useLocale, useTranslations } from "next-intl"
import { useRef, useState } from "react"
import { useRouter } from "@/i18n/navigation"
import { toast } from "sonner"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog"
import { formatMoney } from "@/lib/storefront/format"
import type { Locale } from "@/modules/_shared"

import { formatDateTime, formatOrderDate, formatPercent, hoursLeftCeil } from "../format"
import type { CancelOutcome, CancelPreviewData } from "./types"

export interface CancelSeatDialogProps {
  enrollmentId: string
  courseTitle: string
  dateLabel: string
  preview: CancelPreviewData
  policyHref: string | null
  /** Whose seat this is: the viewer's own, or a guest the viewer booked (name may be missing). */
  seatOf: { own: true } | { own: false; name: string | null; ordinal?: number | null }
}

type Failure = "conflict" | "upstream" | "generic"
type Credit = { amount: number; creditCode: string; creditExpiresAt: string }
type CancelResult = { outcome: CancelOutcome; amount: number } & Partial<Credit>
type CancelResponse = { ok: true; data: CancelResult } | { ok: false }

const FAILURE_BY_STATUS: Record<number, Failure> = { 409: "conflict", 502: "upstream" }

async function requestCancel(enrollmentId: string): Promise<CancelResult | { failure: Failure }> {
  try {
    const res = await fetch(`/api/enrollments/${encodeURIComponent(enrollmentId)}/cancel`, {
      method: "POST",
      headers: { accept: "application/json" },
      credentials: "same-origin",
    })
    if (!res.ok) return { failure: FAILURE_BY_STATUS[res.status] ?? "generic" }
    const body = (await res.json()) as CancelResponse
    return body.ok ? body.data : { failure: "generic" }
  } catch {
    return { failure: "generic" }
  }
}

/**
 * Once a seat is cancelled its button is gone after the page refreshes, so focus goes to the
 * person's line (it stays in place and takes the new state) instead of falling back to the page.
 */
function focusSeatLine(enrollmentId: string) {
  let tries = 0
  const attempt = () => {
    const line = document.querySelector<HTMLElement>(`[data-seat-row][data-enrollment-id="${CSS.escape(enrollmentId)}"]`)
    if (line) line.focus()
    else if (tries++ < 20) window.setTimeout(attempt, 50)
  }
  attempt()
}

/**
 * Cancel one seat. The dialog states the exact outcome from the server-side
 * `previewCancellation` (refund amount, credit or nothing) before the buyer confirms.
 * "Keep my seat" comes first: it is the safe choice and takes the first focus.
 */
export function CancelSeatDialog({ enrollmentId, courseTitle, dateLabel, preview, policyHref, seatOf }: CancelSeatDialogProps) {
  const t = useTranslations("portal.sessions.cancel")
  const locale = useLocale() as Locale
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [credit, setCredit] = useState<Credit | null>(null)
  const [copy, setCopy] = useState<"idle" | "pending" | "copied" | "failed">("idle")
  const inFlight = useRef(false)
  const refocusLine = useRef(false)

  const values = {
    amount: formatMoney(preview.amount, locale),
    percent: formatPercent(preview.percent, locale),
    hours: hoursLeftCeil(preview.hoursBefore),
  }
  const who = seatOf.own ? "own" : seatOf.name ? "guest" : "guest_unnamed"
  // "Alex Martin (2)": guests with the same name, or none, are told apart by a number, never by an email.
  const ordinal = seatOf.own ? null : (seatOf.ordinal ?? null)
  const name = seatOf.own ? "" : ordinal && seatOf.name ? `${seatOf.name} (${ordinal})` : (seatOf.name ?? "")
  const unnamedNumber = ordinal && !seatOf.own && !seatOf.name ? ` (${ordinal})` : ""

  async function confirm() {
    if (inFlight.current) return
    inFlight.current = true
    setSubmitting(true)
    setFailure(null)
    const r = await requestCancel(enrollmentId)
    if ("failure" in r) {
      setFailure(r.failure)
      setSubmitting(false)
      inFlight.current = false
      if (r.failure === "conflict") {
        // Already cancelled or too late: the page is stale, reload it.
        toast.error(t("error.conflict"))
        refocusLine.current = true
        setOpen(false)
        router.refresh()
      }
      return
    }
    refocusLine.current = true
    if (r.outcome === "credit" && r.creditCode && r.creditExpiresAt) {
      setCredit({ amount: r.amount, creditCode: r.creditCode, creditExpiresAt: r.creditExpiresAt })
      setSubmitting(false)
      return
    }
    toast.success(t(`success.${r.outcome}`, { amount: formatMoney(r.amount, locale) }))
    setOpen(false)
    setSubmitting(false)
    inFlight.current = false
    router.refresh()
  }

  async function copyCode(code: string) {
    setCopy("pending")
    try {
      await navigator.clipboard.writeText(code)
      setCopy("copied")
    } catch {
      setCopy("failed")
    }
  }

  function changeOpen(next: boolean) {
    if (submitting || (credit && next)) return
    setOpen(next)
    if (credit) router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <button type="button" className="acc-textbtn" data-cancel-trigger>
          {t("trigger")}
          <span className="sr-only"> {t(`trigger_aria_${who}`, { name, course: courseTitle, date: dateLabel, number: unnamedNumber })}</span>
        </button>
      </DialogTrigger>
      <DialogContent
        closeLabel={t("close")}
        className="acc-dialog"
        data-cancel-dialog
        data-outcome={preview.outcome}
        onCloseAutoFocus={(event) => {
          if (!refocusLine.current) return
          event.preventDefault()
          focusSeatLine(enrollmentId)
        }}
      >
        {credit ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("credit_title")}</DialogTitle>
              <DialogDescription aria-live="polite">
                {t("credit_details", {
                  amount: formatMoney(credit.amount, locale),
                  date: formatOrderDate(credit.creditExpiresAt, locale),
                })}
              </DialogDescription>
            </DialogHeader>
            <code className="select-all">{credit.creditCode}</code>
            <p className="text-sm text-fg-muted">{t("credit_terms")}</p>
            {copy === "failed" && <p role="alert">{t("copy_failed")}</p>}
            <div className="acc-actions">
              <button type="button" className="acc-btn" disabled={copy === "pending"} onClick={() => copyCode(credit.creditCode)}>
                <span aria-live="polite">{t(copy === "copied" ? "copied" : "copy_code")}</span>
              </button>
              <DialogClose asChild>
                <button type="button" className="acc-btn quiet">
                  {t("close")}
                </button>
              </DialogClose>
            </div>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t(`title_${who}`, { name, number: unnamedNumber })}</DialogTitle>
              <DialogDescription>
                {courseTitle} · {dateLabel}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2 text-fg" data-cancel-outcome>
              <p>{t(`outcome.${preview.outcome}`, values)}</p>
              {preview.outcome === "credit" ? (
                <>
                  <p className="text-sm text-fg-muted">{t("credit_emailed")}</p>
                  <p className="text-sm text-fg-muted">{t("credit_terms")}</p>
                </>
              ) : null}
              {preview.outcome === "none" ? <p className="text-sm text-fg-muted">{t("none_hint", values)}</p> : null}
              {preview.deadlineNextTier ? (
                <p className="text-sm text-fg-muted">{t("deadline", { date: formatDateTime(preview.deadlineNextTier, locale) })}</p>
              ) : null}
              {policyHref ? (
                <a href={policyHref} className="acc-quiet-link w-fit text-sm">
                  {t("policy_link")}
                </a>
              ) : null}
            </div>
            {failure && failure !== "conflict" ? (
              <p role="alert" data-cancel-error className="acc-error">
                {t(`error.${failure}`)}
              </p>
            ) : null}
            <div className="acc-actions">
              <DialogClose asChild>
                <button type="button" className="acc-btn" disabled={submitting}>
                  {t(seatOf.own ? "keep_own" : "keep_guest")}
                </button>
              </DialogClose>
              <button type="button" className="acc-btn quiet" onClick={confirm} disabled={submitting} aria-busy={submitting} data-cancel-confirm>
                {submitting ? t("confirming") : failure === "upstream" ? t("retry") : t("confirm")}
              </button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
