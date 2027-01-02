"use client"

import { DatePicker } from "@payloadcms/ui"
import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type Ref } from "react"
import type { Lang } from "../frame/strings"
import { formatTime, weekdayDate } from "../home/format"
import { dayKeyOf } from "../home/week"
import { parseDay, parseTime, timeSlots, validDay, validTime } from "./rules"

type Common = { id: string; label: string; value: string; invalid: boolean; error?: string; required?: boolean; disabled?: boolean; lang: Lang; placeholder?: string; onChange: (value: string) => void; onBlur?: (value: string) => void }

const STEP = 30
const OLD = new Date("1900-01-01T12:00Z")

/** "Wed Jan 27, 2027": the weekday is what gets checked, so it is always shown, and the year too. */
export const dayLabel = (day: string, lang: Lang) => (validDay(day) ? weekdayDate(day, lang, OLD) : day)
/** "6:30 p.m.", as the rest of the admin writes times. January 1 has no clock change in Montréal. */
export const timeLabel = (time: string, lang: Lang) => (validTime(time) ? formatTime("2000-01-01T" + time + ":00-05:00", lang) : time)

/** The draft keeps Montréal text. The calendar speaks browser-local Dates, so both sides use local parts only. */
const dayToDate = (day: string) => (validDay(day) ? new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) : undefined)
const dateToDay = (d: Date) => `${String(d.getFullYear()).padStart(4, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

/** An Escape that closes a list must not reach anything else that listens for it. */
function useEscapeGuard() {
  const open = useRef(false)
  return {
    onKeyDownCapture: (e: KeyboardEvent) => { open.current = e.key === "Escape" && !!document.querySelector(".react-datepicker-popper") },
    onKeyDown: (e: KeyboardEvent) => { if (open.current && e.key === "Escape") { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation() } },
  }
}

function Shell({ id, label, error, children, ...rest }: { id: string; label: string; error?: string; children: React.ReactNode } & Record<string, unknown>) {
  return (
    <div className="cff-picker" {...rest}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <span className="cff-error" id={"err-" + id.replace(/^add-/, "")}>{error}</span>}
    </div>
  )
}

const errorId = (c: Common) => (c.error ? "err-" + c.id.replace(/^add-/, "") : undefined)

/** The text box the calendar shows: it keeps whatever was typed, even when it is not a date yet. */
function DayInput({ text, onText, onEnter, ref, ...props }: { text: string; onText: (text: string) => void; onEnter: () => void; ref?: Ref<HTMLInputElement> } & Record<string, unknown>) {
  // The calendar's own onChange would throw away text it cannot read, so typing never goes to it.
  const rest = { ...props }
  delete rest.value
  delete rest.onChange
  const calendarKeys = rest.onKeyDown as ((e: KeyboardEvent<HTMLInputElement>) => void) | undefined
  delete rest.onKeyDown
  // Enter with text in the box is about that text. The calendar's own Enter would pick its preselected day (today).
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault()
      // Empty box: nobody picked a day, so nothing is chosen. The calendar's Enter is for a day reached with the arrows.
      if (text.trim()) onEnter()
      return
    }
    calendarKeys?.(e)
  }
  return <input {...rest} ref={ref} type="text" value={text} onKeyDown={onKeyDown} onChange={e => onText(e.target.value)} />
}

/** Closes the calendar the way a click elsewhere does: the calendar listens for that on the document. */
const closeCalendar = () => document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
/** While the field has the focus an Escape closes the calendar and leaves focus and text alone. The fake click would blur the field. */
const closeCalendarKeepFocus = (id: string) => {
  const input = document.getElementById(id)
  if (input && document.activeElement === input) input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
  else closeCalendar()
}

export function DayPicker(c: Common & { now?: Date }) {
  const guard = useEscapeGuard()
  const today = dayToDate(dayKeyOf(c.now ?? new Date()))
  const [text, setText] = useState(dayLabel(c.value, c.lang))
  // A day chosen in the calendar, a cleared field or a reset replaces the text. Typing never does.
  const [seen, setSeen] = useState(c.value)
  if (seen !== c.value) {
    setSeen(c.value)
    if (c.value !== (parseDay(text) ?? text.trim())) setText(dayLabel(c.value, c.lang))
  }
  const onText = (next: string) => {
    setText(next)
    const day = parseDay(next)
    c.onChange(day ?? next.trim())
    // A whole valid date is done: the calendar must not sit over the next field.
    if (day) closeCalendarKeepFocus(c.id)
  }
  const blur = () => {
    // The field shows the long label of the current value: check the value, the label is not a typed date.
    if (validDay(c.value) && text === dayLabel(c.value, c.lang)) return c.onBlur?.(c.value)
    const day = parseDay(text)
    if (day) setText(dayLabel(day, c.lang))
    c.onBlur?.(day ?? text.trim())
  }
  // Enter: a date that reads is kept as typed, one that doesn't stays typed with its error.
  const enter = () => {
    blur()
    closeCalendarKeepFocus(c.id)
  }
  // The calendar closes when focus leaves the field and the calendar, whichever way it goes.
  // No next target (input.blur(), a click on nothing) closes it too, except a press inside the calendar itself.
  const pressing = useRef(false)
  const focusOut = (e: FocusEvent<HTMLDivElement>) => {
    const next = e.relatedTarget as Node | null
    if (next ? !e.currentTarget.contains(next) : !pressing.current) closeCalendar()
  }
  return (
    <Shell id={c.id} label={c.label} error={c.error} onBlur={focusOut}
      onMouseDownCapture={(e: ReactMouseEvent) => { if (!(e.target as Element).closest?.(".react-datepicker")) return; pressing.current = true; setTimeout(() => { pressing.current = false }, 300) }} {...guard}>
      <DatePicker
        value={dayToDate(c.value)} readOnly={c.disabled} minDate={today} placeholder="yyyy-mm-dd"
        pickerAppearance="default" displayFormat="yyyy-MM-dd"
        onChange={() => c.onChange("")}
        overrides={{
          id: c.id, name: c.id.replace(/^add-/, ""), autoComplete: "off", ariaInvalid: c.invalid ? "true" : "false",
          ariaDescribedBy: errorId(c), ariaRequired: c.required ? "true" : undefined,
          popperProps: { strategy: "fixed" as const }, popperPlacement: "bottom-start" as const,
          shouldCloseOnSelect: true, strictParsing: true,
          // Payload's own onChange moves the time of day; the draft wants the calendar day as it was clicked.
          onChange: (d: Date | null) => { if (d instanceof Date && !Number.isNaN(+d)) c.onChange(dateToDay(d)) },
          onBlur: blur,
          customInput: <DayInput text={text} onText={onText} onEnter={enter} />,
        }}
      />
    </Shell>
  )
}

/** A text box with a list of times: the combobox pattern, so focus stays in the box and the list follows it. */
export function TimePicker(c: Common & { after?: string }) {
  const list = useId()
  const box = useRef<HTMLInputElement>(null)
  const menu = useRef<HTMLUListElement>(null)
  const slots = timeSlots(STEP, c.after ?? "")
  const [text, setText] = useState(timeLabel(c.value, c.lang))
  const [seen, setSeen] = useState(c.value)
  if (seen !== c.value) {
    setSeen(c.value)
    if (c.value !== (parseTime(text) ?? text.trim())) setText(timeLabel(c.value, c.lang))
  }
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [place, setPlace] = useState<{ top?: number; bottom?: number; left: number; width: number; maxHeight: number }>({ left: 0, width: 0, maxHeight: 240 })
  const shown = open && slots.length > 0
  const optionId = (slot: string) => `${list}-${slot.replace(":", "")}`

  // The list is fixed to the screen so the panel never cuts it off. It opens upward when there is more room there.
  useLayoutEffect(() => {
    if (!shown) return
    const fit = () => {
      const r = box.current?.getBoundingClientRect()
      if (!r) return
      const below = window.innerHeight - r.bottom - 8
      const above = r.top - 8
      const up = below < 200 && above > below
      setPlace(up
        ? { bottom: window.innerHeight - r.top + 4, left: r.left, width: r.width, maxHeight: Math.min(260, above - 4) }
        : { top: r.bottom + 4, left: r.left, width: r.width, maxHeight: Math.min(260, below - 4) })
    }
    fit()
    window.addEventListener("resize", fit)
    window.addEventListener("scroll", fit, true)
    return () => { window.removeEventListener("resize", fit); window.removeEventListener("scroll", fit, true) }
  }, [shown])

  const current = slots.indexOf(c.value)
  // Only when the list opens or the active row changes: scrolling by hand renders too, and must not be undone.
  const target = active >= 0 ? slots[active] : slots[current]
  useEffect(() => {
    if (shown && target) menu.current?.querySelector<HTMLElement>("#" + CSS.escape(`${list}-${target.replace(":", "")}`))?.scrollIntoView({ block: "nearest" })
  }, [shown, target, list])

  const close = () => { setOpen(false); setActive(-1) }
  const choose = (slot: string) => {
    setText(timeLabel(slot, c.lang))
    c.onChange(slot)
    c.onBlur?.(slot)
    close()
  }
  const onText = (next: string) => {
    setText(next)
    setOpen(true)
    setActive(-1)
    c.onChange(parseTime(next) ?? next.trim())
  }
  const move = (step: number) => {
    if (!slots.length) return
    setOpen(true)
    setActive(a => (a < 0 ? (current >= 0 ? current : step > 0 ? 0 : slots.length - 1) : Math.min(slots.length - 1, Math.max(0, a + step))))
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      move(e.key === "ArrowDown" ? 1 : -1)
    } else if (e.key === "Enter" && shown && active >= 0) {
      e.preventDefault()
      choose(slots[active] ?? "")
    } else if (e.key === "Escape" && open) {
      // Closes the list only. The focus never left the box, so it stays there.
      e.preventDefault()
      e.stopPropagation()
      e.nativeEvent.stopImmediatePropagation()
      close()
    }
  }
  const onBlur = () => {
    close()
    const time = parseTime(text)
    if (time) setText(timeLabel(time, c.lang))
    c.onBlur?.(time ?? text.trim())
  }

  return (
    <Shell id={c.id} label={c.label} error={c.error}>
      <input
        ref={box} id={c.id} name={c.id.replace(/^add-/, "")} type="text" role="combobox" autoComplete="off" autoCapitalize="off" spellCheck={false}
        value={text} placeholder={c.placeholder} disabled={c.disabled} required={c.required}
        aria-expanded={shown} aria-controls={shown ? list : undefined} aria-autocomplete="none" aria-haspopup="listbox"
        aria-activedescendant={shown && active >= 0 ? optionId(slots[active] ?? "") : undefined}
        aria-invalid={c.invalid} aria-describedby={errorId(c)}
        onChange={e => onText(e.target.value)} onKeyDown={onKeyDown} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={onBlur}
      />
      {shown && (
        <ul ref={menu} id={list} role="listbox" aria-label={c.label} className="cff-times" style={place}>
          {slots.map((slot, i) => (
            <li
              key={slot} id={optionId(slot)} role="option" aria-selected={slot === c.value} data-active={i === active || undefined}
              onMouseDown={e => e.preventDefault()} onClick={() => choose(slot)}
            >{timeLabel(slot, c.lang)}</li>
          ))}
        </ul>
      )}
    </Shell>
  )
}
