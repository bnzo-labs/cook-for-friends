"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { strings, type Lang } from "../frame/strings"
import type { Group } from "./search-rules"
import { words } from "./strings"
import "./search.css"

export function SearchBox({ lang }: { lang: Lang }) {
  const t = words(lang)
  const headings = strings(lang)
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [answer, setAnswer] = useState<Group[] | "failed" | null>(null)
  const query = value.trim()
  const groups = Array.isArray(answer) ? answer : []
  const hits = groups.flatMap((group) => group.rows)
  const selected = hits[active]
  const optionId = selected && `cff-hit-${selected.kind}-${selected.id}`
  const message =
    query.length < 2 ? t.empty : answer === null ? t.loading : answer === "failed" ? t.failed : !hits.length ? t.none : ""

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || document.querySelector("dialog[open], [aria-modal=true]:not([aria-hidden=true])"))
        return
      const mod = e.ctrlKey || e.metaKey
      const typing =
        e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest("input, textarea, select, [role=textbox]"))
      if ((mod && e.key.toLowerCase() === "k") || (!typing && !mod && e.key === "/")) {
        e.preventDefault()
        input.current?.focus()
        if (mod) input.current?.select()
      }
    }
    document.addEventListener("keydown", shortcut)
    return () => document.removeEventListener("keydown", shortcut)
  }, [])

  useEffect(() => {
    if (!open || query.length < 2) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/admin-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, lang }),
          signal,
        })
        if (!response.ok) throw new Error()
        const data = await response.json()
        if (!Array.isArray(data)) throw new Error()
        if (!signal.aborted) setAnswer(data)
      } catch {
        if (!signal.aborted) setAnswer("failed")
      }
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, query, lang])

  useEffect(() => {
    if (open && optionId) document.getElementById(optionId)?.scrollIntoView({ block: "nearest" })
  }, [open, optionId])

  function change(next: string) {
    if (next.trim() !== query) setAnswer(null)
    setValue(next)
    setActive(0)
    setOpen(true)
  }
  function close() {
    setOpen(false)
    setAnswer(null)
    setActive(0)
  }
  function choose(address: string) {
    setValue("")
    close()
    input.current?.blur()
    router.push(address)
  }

  return (
    <div
      className="cff-top__slot cff-search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close()
      }}
    >
      <div className="cff-search__field">
        <input
          ref={input}
          role="combobox"
          aria-label={t.label}
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls="cff-results"
          aria-activedescendant={open ? optionId : undefined}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={100}
          value={value}
          onChange={(e) => change(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault()
              if (hits.length) setActive((active + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length)
            } else if (e.key === "Enter" && open && optionId) {
              e.preventDefault()
              // Payload checks link clicks for unsaved edits before navigation.
              document.getElementById(optionId)?.click()
            } else if (e.key === "Escape") {
              e.preventDefault()
              e.stopPropagation()
              if (value) change("")
              else input.current?.blur()
            }
          }}
        />
        {!value && (
          <span aria-hidden="true">
            <span>{t.label}</span>
            <span>{t.short}</span>
            <kbd>{t.hint}</kbd>
          </span>
        )}
        {value && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              change("")
              input.current?.focus()
            }}
          >
            {t.clear}
          </button>
        )}
      </div>
      <div className="cff-search__results" hidden={!open}>
        {message && <p>{message}</p>}
        <div role="listbox" id="cff-results" aria-label={t.results}>
          {groups.map(({ kind, rows, total }) => (
            <div key={kind} role="group" aria-labelledby={`cff-group-${kind}`}>
              <div id={`cff-group-${kind}`}>
                {headings[kind]}
                {total > rows.length && ` (${total})`}
              </div>
              {rows.map((row) => (
                <a
                  key={row.id}
                  id={`cff-hit-${kind}-${row.id}`}
                  role="option"
                  aria-selected={row === selected}
                  tabIndex={-1}
                  href={row.address}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return
                    e.preventDefault()
                    choose(row.address)
                  }}
                >
                  <b>{row.title}</b>
                  <span>{row.detail}</span>
                </a>
              ))}
            </div>
          ))}
        </div>
      </div>
      <span className="cff-vh" role="status">
        {open && (message || t.count(groups.reduce((sum, group) => sum + group.total, 0)))}
      </span>
    </div>
  )
}
