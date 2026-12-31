"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { strings, type Lang } from "../frame/strings"
import { longDate } from "../home/format"
import { mondayOf } from "../home/week"
import { previous, sameDay, saveClass } from "./data"
import { blank, validDay, validate, type Draft, type Errors } from "./rules"
import { labels } from "./strings"

type Course = { id: number; title: string; price: number; draft: boolean; sync: boolean }
type Field = keyof Draft

export function AddForm({ courses, admin, lang, heading }: { courses: Course[]; admin: string; lang: Lang; heading: string }) {
  const t = labels[lang]
  const [draft, setDraft] = useState(blank)
  const [errors, setErrors] = useState<Errors>({})
  const [notice, setNotice] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [schedule, setSchedule] = useState("")
  const locked = useRef(false)
  const sequence = useRef(0)
  const course = courses.find(c => String(c.id) === draft.course)

  useEffect(() => {
    document.getElementById(heading)?.focus()
    return () => document.querySelector<HTMLElement>(".cff-add")?.focus({ preventScroll: true })
  }, [heading])

  async function choose(id: string) {
    const request = ++sequence.current
    setDraft(d => ({ ...blank, date: d.date, course: id }))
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

  function field(key: Field, type = "text") {
    const attrs = {
      id: "add-" + key, name: key, value: draft[key], required: ["course", "date", "start", "end", "capacity"].includes(key),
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
        ) : (
          <input {...attrs} type={type} inputMode={key === "capacity" ? "numeric" : undefined}
            disabled={loading && key !== "date"} onChange={e => {
              const value = e.target.value
              setDraft(d => ({ ...d, [key]: value }))
              setErrors(old => ({ ...old, [key]: undefined }))
              if (key === "date") setSchedule(validDay(value) ? t.loading : "")
            }} />
        )}
        {errors[key] && <span className="cff-error" id={"err-" + key}>{errors[key]}</span>}
      </div>
    )
  }

  const place = [draft.name, draft.address, draft.city, draft.postalCode].filter(Boolean).join(", ")
  return (
    <form className="cff-create" noValidate onSubmit={submit}>
      <fieldset disabled={saving}>
        {field("course")}
        <div aria-live="polite">
          {course && <p>{t.price} · {new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(course.price / 100)}</p>}
          {loading && <p>{t.loading}</p>}
        </div>
        <div className="cff-create__pair">{field("date", "date")}{field("capacity")}</div>
        <div className="cff-create__pair">{field("start", "time")}{field("end", "time")}</div>
        <div className="cff-soft">{t.zone}</div>
        <div aria-live="polite">{schedule}</div>
        <details>
          <summary>{t.place}{place && " · " + place}</summary>
          {field("name")}{field("address")}
          <div className="cff-create__pair">{field("city")}{field("postalCode")}</div>
          {field("mapsUrl", "url")}
        </details>
        <div aria-live="polite" className={course?.draft || course?.sync ? "cff-amber" : "cff-soft"}>
          {course?.draft && <p>{t.draft}</p>}
          {course?.sync && <p>{t.sync}</p>}
          {course && !course.draft && !course.sync && t.live}
        </div>
        {notice && <p role="alert" className="cff-error">{notice}</p>}
        <button type="submit" className="cff-btn" disabled={loading || saving}>{saving ? t.saving : strings(lang).addClass}</button>
      </fieldset>
      <a className="cff-create-more" aria-disabled={saving} href={saving ? undefined : admin + "/collections/sessions/create"}>{t.more}</a>
    </form>
  )
}
