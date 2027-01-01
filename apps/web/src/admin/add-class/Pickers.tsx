"use client"

import { DatePicker } from "@payloadcms/ui"
import { useRef, type KeyboardEvent } from "react"
import { dayKeyOf } from "../home/week"
import { labels } from "./strings"

type Words = (typeof labels)["en"]
type Common = { id: string; label: string; value: string; invalid: boolean; error?: string; required?: boolean; disabled?: boolean; onChange: (value: string) => void }

const pad = (n: number) => String(n).padStart(2, "0")
// Typing accepts the list's own format and 24-hour times such as 18:15.
const TIME_FORMATS = ["h:mm aa", "H:mm", "HH:mm"]
const STEP = 30

/** The draft keeps Montréal text. The picker speaks browser-local Dates, so both sides use local parts only. */
const dayToDate = (day: string) => (/^\d{4}-\d\d-\d\d$/.test(day) ? new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) : undefined)
const dateToDay = (d: Date) => `${String(d.getFullYear()).padStart(4, "0")}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const timeToDate = (time: string) => (/^\d\d:\d\d$/.test(time) ? new Date(2000, 0, 1, +time.slice(0, 2), +time.slice(3, 5)) : undefined)
const dateToTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

/** An Escape that closes a list must not reach anything else that listens for it. */
function useEscapeGuard() {
  const open = useRef(false)
  return {
    onKeyDownCapture: (e: KeyboardEvent) => { open.current = e.key === "Escape" && !!document.querySelector(".react-datepicker-popper") },
    onKeyDown: (e: KeyboardEvent) => { if (open.current && e.key === "Escape") { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation() } },
  }
}

function Shell({ id, label, error, guard, children }: { id: string; label: string; error?: string; guard: ReturnType<typeof useEscapeGuard>; children: React.ReactNode }) {
  return (
    <div className="cff-picker" {...guard}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <span className="cff-error" id={"err-" + id.replace(/^add-/, "")}>{error}</span>}
    </div>
  )
}

const shared = (c: Common) => ({
  id: c.id, name: c.id.replace(/^add-/, ""), autoComplete: "off", ariaInvalid: c.invalid ? "true" : "false",
  ariaDescribedBy: c.error ? "err-" + c.id.replace(/^add-/, "") : undefined, ariaRequired: c.required ? "true" : undefined,
  popperProps: { strategy: "fixed" as const }, popperPlacement: "bottom-start" as const,
  shouldCloseOnSelect: true,
})

export function DayPicker(c: Common & { words: Words; now?: Date }) {
  const guard = useEscapeGuard()
  const today = dayToDate(dayKeyOf(c.now ?? new Date()))
  return (
    <Shell id={c.id} label={c.label} error={c.error} guard={guard}>
      <DatePicker
        value={dayToDate(c.value)} readOnly={c.disabled} minDate={today} placeholder="yyyy-mm-dd"
        pickerAppearance="default" displayFormat="yyyy-MM-dd"
        onChange={d => c.onChange(d instanceof Date && !Number.isNaN(+d) ? dateToDay(d) : "")}
        overrides={{ ...shared(c), dateFormat: ["yyyy-MM-dd"], strictParsing: true }}
      />
    </Shell>
  )
}

/** The first list slot after `time`, so an end time is always later than the start. */
function after(time: string) {
  const d = timeToDate(time)
  if (!d) return undefined
  const minutes = Math.min((Math.floor((d.getHours() * 60 + d.getMinutes()) / STEP) + 1) * STEP, 24 * 60 - STEP)
  return new Date(2000, 0, 1, 0, minutes)
}

export function TimePicker(c: Common & { words: Words; after?: string }) {
  const guard = useEscapeGuard()
  const min = c.after ? after(c.after) : undefined
  return (
    <Shell id={c.id} label={c.label} error={c.error} guard={guard}>
      <DatePicker
        value={timeToDate(c.value)} readOnly={c.disabled} placeholder={c.words.timeHint}
        pickerAppearance="timeOnly" timeIntervals={STEP} timeFormat="h:mm aa" displayFormat="h:mm aa"
        minTime={min} maxTime={min ? new Date(2000, 0, 1, 23, 59) : undefined}
        onChange={d => c.onChange(d instanceof Date && !Number.isNaN(+d) ? dateToTime(d) : "")}
        overrides={{ ...shared(c), dateFormat: TIME_FORMATS, showTimeSelectOnly: true, timeCaption: c.words.timeCaption, strictParsing: true }}
      />
    </Shell>
  )
}
