"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { strings, type Lang } from "../frame/strings"
import { longDate } from "../home/format"
import { mondayOf } from "../home/week"
import { previous, sameDay, saveClass } from "./data"
import { DayPicker, TimePicker } from "./Pickers"
import { blank, validDay, validate, type Draft, type Errors } from "./rules"
import { labels } from "./strings"

type Course = { id: number; title: string; price: number; draft: boolean; sync: boolean }
type Field = keyof Draft
const LEVELS = ["beginner", "intermediate", "advanced"] as const

export function AddForm({ courses, admin, lang, heading, closeHref }: { courses: Course[]; admin: string; lang: Lang; heading: string; closeHref: string }) {
  const t = labels[lang]
  const router = useRouter()
  const [draft, setDraft] = useState(blank)
  const [errors, setErrors] = useState<Errors>({})
  const [notice, setNotice] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [schedule, setSchedule] = useState("")
  const locked = useRef(false)
  const leaving = useRef(false)
  const sequence = useRef(0)
  const ask = useRef<HTMLDialogElement>(null)
  const course = courses.find(c => String(c.id) === draft.course)
  const dirty = (Object.keys(blank) as Field[]).some(k => draft[k] !== blank[k])

  useEffect(() => {
    document.getElementById(heading)?.focus()
    return () => document.querySelector<HTMLElement>(".cff-add")?.focus({ preventScroll: true })
  }, [heading])

  // With something typed, the panel's Close and Back links ask first. With nothing typed they just close.
  useEffect(() => {
    if (!dirty) return
    const intercept = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a.cff-panel__close, a.cff-panel__back")
      if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      e.stopPropagation()
      if (!ask.current?.open) ask.current?.showModal()
    }
    const warn = (e: BeforeUnloadEvent) => { if (!leaving.current) e.preventDefault() }
    document.addEventListener("click", intercept, true)
    window.addEventListener("beforeunload", warn)
    return () => {
      document.removeEventListener("click", intercept, true)
      window.removeEventListener("beforeunload", warn)
    }
  }, [dirty])

  async function choose(id: string) {
    const request = ++sequence.current
    // Times, seats and place follow the course. Date, level and notes stay as typed.
    setDraft(d => ({ ...blank, date: d.date, level: d.level, notes: d.notes, course: id }))
    setErrors({})
    setNotice("")
    setLoading(!!id)
    if (!id) return
    try {
      const values = await previous(Number(id), lang)
      if (request === sequence.current) setDraft(d => ({ ...d, ...values }))
    } catch {
      if (request === sequence.current) setNotice(t.failedLoad)
    } finally {
      if (request === sequence.current) setLoading(false)
    }
  }

  useEffect(() => {
    if (!validDay(draft.date)) return
    let active = true
    const timer = setTimeout(() => {
      sameDay(draft.date, lang).then(items => {
        if (!active) return
        const list = new Intl.ListFormat(lang).format(items)
        const summary = list ? t.same + " " + list + (list.endsWith(".") ? "" : ".") : t.empty
        setSchedule(longDate(draft.date, lang) + ". " + summary)
      }).catch(() => { if (active) setSchedule(t.failedLoad) })
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [draft.date, lang, t])

  function invalid(errors: Errors) {
    setErrors(errors)
    requestAnimationFrame(() => {
      const first = document.querySelector<HTMLElement>(".cff-create [aria-invalid=true]")
      const details = first?.closest("details")
      if (details) details.open = true
      first?.focus()
    })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (locked.current || loading) return
    const { errors } = validate(draft, lang)
    if (Object.keys(errors).length) return invalid(errors)
    locked.current = true
    setSaving(true)
    try {
      const result = await saveClass(draft, lang)
      if ("id" in result) {
        leaving.current = true
        window.location.replace(admin + "?week=" + mondayOf(draft.date) + "&class=" + result.id)
        return
      }
      setNotice("")
      invalid(result.errors)
    } catch {
      setNotice(t.failed)
    }
    locked.current = false
    setSaving(false)
  }

  function set(key: Field, value: string) {
    setDraft(d => ({ ...d, [key]: value }))
    setErrors(old => ({ ...old, [key]: undefined }))
  }

  function field(key: Field, type = "text") {
    const attrs = {
      id: "add-" + key, name: key, value: draft[key], required: ["course", "capacity"].includes(key),
      "aria-invalid": !!errors[key], "aria-describedby": errors[key] ? "err-" + key : undefined,
    }
    return (
      <div>
        <label htmlFor={attrs.id}>{t[key]}</label>
        {key === "course" ? (
          <select {...attrs} onChange={e => void choose(e.target.value)}>
            <option value="">{t.choose}</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        ) : key === "level" ? (
          <select {...attrs} onChange={e => set(key, e.target.value)}>
            <option value="">{t.levelNone}</option>
            {LEVELS.map(l => <option key={l} value={l}>{t[l]}</option>)}
          </select>
        ) : key === "notes" ? (
          <textarea {...attrs} rows={3} aria-describedby={[attrs["aria-describedby"], "add-notes-hint"].filter(Boolean).join(" ")} onChange={e => set(key, e.target.value)} />
        ) : (
          <input {...attrs} type={type} inputMode={key === "capacity" ? "numeric" : undefined}
            disabled={loading} onChange={e => set(key, e.target.value)} />
        )}
        {key === "notes" && <span className="cff-soft" id="add-notes-hint">{t.notesHint}</span>}
        {errors[key] && <span className="cff-error" id={"err-" + key}>{errors[key]}</span>}
      </div>
    )
  }

  const pick = (key: "date" | "start" | "end") => ({
    id: "add-" + key, label: t[key], value: draft[key], invalid: !!errors[key], error: errors[key], required: true, words: t,
    onChange: (value: string) => {
      set(key, value)
      if (key === "date") setSchedule(validDay(value) ? t.loading : "")
    },
  })

  const place = [draft.name, draft.address, draft.city, draft.postalCode].filter(Boolean).join(", ")
  return (
    <form className="cff-create" noValidate onSubmit={submit}>
      <fieldset disabled={saving}>
        {field("course")}
        <div aria-live="polite">
          {course && <p>{t.price} · {new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(course.price / 100)}</p>}
          {loading && <p>{t.loading}</p>}
        </div>
        <div className="cff-create__pair"><DayPicker {...pick("date")} />{field("capacity")}</div>
        <div className="cff-create__pair">
          <TimePicker {...pick("start")} disabled={loading} />
          <TimePicker {...pick("end")} disabled={loading} after={draft.start} />
        </div>
        <div className="cff-soft">{t.zone}</div>
        <div aria-live="polite">{schedule}</div>
        <details>
          <summary>{t.place}{place && " · " + place}</summary>
          {field("name")}{field("address")}
          <div className="cff-create__pair">{field("city")}{field("postalCode")}</div>
          {field("mapsUrl", "url")}
        </details>
        <details>
          <summary>{t.more}</summary>
          {field("level")}{field("notes")}
        </details>
        <div aria-live="polite" className={course?.draft || course?.sync ? "cff-amber" : "cff-soft"}>
          {course?.draft && <p>{t.draft}</p>}
          {course?.sync && <p>{t.sync}</p>}
          {course && !course.draft && !course.sync && t.live}
        </div>
        {notice && <p role="alert" className="cff-error">{notice}</p>}
        <button type="submit" className="cff-btn" disabled={loading || saving}>{saving ? t.saving : strings(lang).addClass}</button>
      </fieldset>
      <dialog ref={ask} className="cff-keep" aria-labelledby="cff-keep-h" aria-describedby="cff-keep-b">
        <h3 id="cff-keep-h">{t.keepTitle}</h3>
        <p id="cff-keep-b">{t.keepBody}</p>
        <div className="cff-keep__actions">
          <button type="button" className="cff-btn cff-keep__main" autoFocus onClick={() => ask.current?.close()}>{t.keep}</button>
          <button type="button" className="cff-btn" onClick={() => { leaving.current = true; ask.current?.close(); router.push(closeHref, { scroll: false }) }}>{t.discard}</button>
        </div>
      </dialog>
    </form>
  )
}
