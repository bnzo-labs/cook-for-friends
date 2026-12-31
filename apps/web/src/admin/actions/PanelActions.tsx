"use client"

import { useRouter } from "next/navigation"
import { createContext, useContext, useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react"
import type { StaffPreview } from "../CancelSeat/CancelSeatControl"
import type { Lang } from "../frame/strings"
import type { PanelData } from "../home/panel-data"
import type { Preview } from "./rules"
import { words } from "./strings"
import "./actions.css"

type Person = PanelData["coming"][number]
type Target = { kind: "seat"; person: Person } | { kind: "class" }
type Confirmation = { kind: "seat"; person: Person; amounts: StaffPreview } | { kind: "class"; amounts: Preview }
const Actions = createContext<(target: Target) => void>(() => {})
const seatUrl = (person: Person) => `/api/enrollments/${person.enrollmentId}/cancel`
const post = (url: string, data: unknown) => fetch(url, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
})
const focusPanel = () => document.getElementById("cff-panel-h")?.focus()

function actionError(status: number, kind: Target["kind"] | "email", lang: Lang) {
  const t = words[lang]
  if (status === 401 || status === 403) return t.forbidden
  if (status === 409) return t[`${kind}Conflict`]
  if (status === 429 && kind !== "email") return t.limited
  return t.error
}

export function PanelActions({ id, title, lang, settling, children }: {
  id: number; title: string; lang: Lang; settling: boolean; children: ReactNode
}) {
  const t = words[lang]
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const [target, setTarget] = useState<Target>()
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [error, setError] = useState<string>()
  const [retry, setRetry] = useState<Person>()
  const [busy, run] = useTransition()
  const money = (amount: number) => new Intl.NumberFormat(lang === "en" ? "en-CA" : "es-419",
    { style: "currency", currency: "CAD" }).format(amount / 100)

  // The job runs separately. Stop refreshing once the seats and waitlist clear.
  useEffect(() => {
    if (!settling) return
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh()
    }, 30000)
    return () => clearInterval(timer)
  }, [settling, router])

  useEffect(() => {
    if (target) dialog.current?.showModal()
  }, [target])

  // Ignore a late preview if Escape closed the dialog or another seat was opened.
  useEffect(() => {
    if (!target) return
    let active = true
    async function preview(item: Target): Promise<Confirmation> {
      if (item.kind === "class") {
        const response = await post("/api/admin-class", { action: "preview", id })
        if (!response.ok) throw response
        return { ...item, amounts: await response.json() }
      }
      const response = await fetch(seatUrl(item.person), { cache: "no-store" })
      if (!response.ok) throw response
      const { data } = await response.json() as { data: StaffPreview }
      if (!data.allowed) throw new Response(null, { status: 409 })
      return { ...item, amounts: data }
    }
    void preview(target).then(value => { if (active) setConfirmation(value) })
      .catch((e: unknown) => { if (active) setError(actionError(e instanceof Response ? e.status : 0, target.kind, lang)) })
    return () => { active = false }
  }, [target, id, lang])

  function closeDialog() {
    dialog.current?.close()
    setTarget(undefined)
  }

  function submit(item: Confirmation, mode: string) {
    if (busy) return
    setError(undefined)
    run(async () => {
      try {
        const response = item.kind === "class"
          ? await post("/api/admin-class", { id, action: "cancel", preview: item.amounts })
          : await post(seatUrl(item.person), { mode })
        if (!response.ok) {
          if (response.status !== 502 || item.kind !== "seat" || (await response.json()).error?.code !== "UPSTREAM") throw response
          setRetry(item.person)
        } else if (item.kind === "seat" && retry?.enrollmentId === item.person.enrollmentId) {
          setRetry(undefined)
        }
        closeDialog()
        focusPanel()
        router.refresh()
      } catch (e) {
        setError(actionError(e instanceof Response ? e.status : 0, item.kind, lang))
        setConfirmation(undefined)
      }
    })
  }

  const seat = confirmation?.kind === "seat" ? confirmation.amounts : null
  const summary = confirmation?.kind === "class" ? confirmation.amounts : null
  const isSeat = target?.kind === "seat"
  const open = (item: Target) => {
    setConfirmation(undefined)
    setError(undefined)
    setTarget(item)
  }
  return (
    <Actions.Provider value={open}>
      {retry && <p role="alert" className="cff-error">{retry.name} — {t.pending}{" "}
        <button className="cff-btn" type="button" onClick={() => open({ kind: "seat", person: retry })}>{t.retry}</button>
      </p>}
      {children}
      {target && <dialog className="cff-panel-confirm" ref={dialog} aria-labelledby="cff-confirm-title"
        onCancel={event => { event.preventDefault(); if (!busy) closeDialog() }}
        onClick={event => {
          if (busy || event.target !== event.currentTarget) return
          const r = event.currentTarget.getBoundingClientRect()
          if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeDialog()
        }}>
        <form onSubmit={event => {
          event.preventDefault()
          if (confirmation) submit(confirmation, String(new FormData(event.currentTarget).get("mode") ?? "policy"))
        }}>
          <h2 id="cff-confirm-title">{lang === "es" && "¿"}{isSeat ? `${t.seat} — ${target.person.name}` : `${t.cancel} — ${title}`}?</h2>
          {error ? <p role="alert" className="cff-error">{error}</p> : !confirmation && <p role="status">{t.loading}</p>}
          {seat && <>
            {!seat.retry && <label><input type="radio" name="mode" value="full" defaultChecked /> {t.full} · {money(seat.full.amount)}</label>}
            <label><input type="radio" name="mode" value="policy" defaultChecked={seat.retry} />
              {" "}{seat.policy.outcome === "none" ? t.none : <>{seat.retry ? t.retry : t.policy} · {t[seat.policy.outcome]} {money(seat.policy.amount)} ({seat.policy.percent}{lang === "es" ? " %" : "%"})</>}
            </label>
            <p>{t.buyer}</p>
          </>}
          {summary && <ul>
            <li>{t.seats} · {summary.seats}</li>
            <li>{t.total} · <strong>{money(summary.total)}</strong></li>
            <li>{t.waiting} · {summary.waiting}</li>
            <li>{t.closed}</li>
          </ul>}
          {confirmation && <p>{t.irreversible}</p>}
          <div className="cff-acts">
            <button type="button" className="cff-btn" disabled={busy} onClick={closeDialog}>
              {isSeat ? t.keep : t.stay}
            </button>
            {confirmation && <button className="cff-btn cff-risk" disabled={busy} type="submit">
              {seat?.retry ? t.retry : isSeat ? t.seat : t.cancel}
            </button>}
          </div>
        </form>
      </dialog>}
    </Actions.Provider>
  )
}

export function Cancel({ person, lang }: { person?: Person; lang: Lang }) {
  const open = useContext(Actions)
  const label = person ? words[lang].seat : words[lang].cancel
  return <button type="button" className="cff-cancel" aria-label={person ? `${label} — ${person.name}` : label}
    onClick={() => open(person ? { kind: "seat", person } : { kind: "class" })}>{label}</button>
}

export function Attendance({ person, lang }: { person: Person; lang: Lang }) {
  const router = useRouter()
  const t = words[lang]
  const [pending, run] = useTransition()
  const [failed, setFailed] = useState(false)
  const [value, setValue] = useOptimistic(person.attendance)
  return <>
    <select className="cff-attendance" aria-label={`${t.attendance} — ${person.name}`} value={value}
      aria-disabled={pending} onChange={event => {
        if (pending) return
        const attendance = event.target.value as Person["attendance"]
        setFailed(false)
        run(async () => {
          setValue(attendance)
          try {
            const response = await post(`/api/enrollments/${person.enrollmentId}/attendance`, { attendance })
            if (!response.ok) throw new Error()
            router.refresh()
          } catch {
            setFailed(true)
          }
        })
      }}>
      {(["unknown", "present", "absent"] as const).map(key => <option key={key} value={key}>{t[key]}</option>)}
    </select>
    {failed && <span className="cff-error" role="alert">{t.saveError}</span>}
  </>
}

export function EmailWaiting({ id, lang, reason }: { id: number; lang: Lang; reason: "ended" | "noSeats" | "nobody" | null }) {
  const router = useRouter()
  const t = words[lang]
  const [busy, run] = useTransition()
  const [message, setMessage] = useState("")
  const status = useRef<HTMLParagraphElement>(null)
  return <>
    <p className="cff-soft">{reason ? t[reason] : t.first}</p>
    {!reason && <button type="button" className="cff-btn" disabled={busy} onClick={() => {
      run(async () => {
        try {
          const response = await post("/api/admin-class", { action: "email", id })
          setMessage(response.ok ? `${t.sent} · ${(await response.json()).sent}` : actionError(response.status, "email", lang))
        } catch {
          setMessage(t.error)
        }
        router.refresh()
        status.current?.focus()
      })
    }}>{t.email}</button>}
    <p ref={status} tabIndex={-1} role="status">{message}</p>
  </>
}
