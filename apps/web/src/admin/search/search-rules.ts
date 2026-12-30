import { isUpcoming } from "../lists/class-rules"

type Kind = "customers" | "classes" | "orders" | "courses"
type Row = { kind: Kind; id: number; title: string; detail: string; address: string }
export type Group = { kind: Kind; total: number; rows: Row[] }
export type Candidate = Row & { extra?: string; phone?: string; startsAt?: string; past?: boolean }

export function classFilter(start: string, status: string, now: Date) {
  if (status === "cancelled") return "cancelled"
  return status === "completed" || !isUpcoming(start, now) ? "past" : "upcoming"
}

const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[#,]/g, " ").trim()

function phoneDigits(value: string) {
  return value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")
}

function score(row: Candidate, words: string[]) {
  const phone = row.phone ?? ""
  const detail = row.kind === "courses" || row.kind === "orders" ? "" : row.detail
  const text = normalize([row.title, detail, row.extra, phone, phoneDigits(phone)].join(" "))
  if (!words.every((word) => text.includes(word))) return -1
  const starts = text.split(/[^\p{L}\p{N}]+/u)
  return words.every((word) => (" " + text).includes(" " + word) || starts.some((s) => s.startsWith(word))) ? 0 : 1
}

export function rank(query: string, candidates: Candidate[]): Group[] {
  const q = normalize(query)
  if (!q) return []
  const words = q.split(/\s+/)
  // Only compact phone-shaped terms for customer records. Keep order IDs and emails intact.
  const phoneWords = q
    .replace(/(^|\s)([+(]?\d[\d().+ -]*\d)(?=\s|$)/g, (_, space: string, number: string) => space + phoneDigits(number))
    .split(/\s+/)
  const kinds: Kind[] = /^\d+$/.test(words[0]!)
    ? ["orders", "customers", "classes", "courses"]
    : ["customers", "classes", "orders", "courses"]
  return kinds.flatMap((kind) => {
    const hits = candidates
      .filter((row) => row.kind === kind)
      .map((row) => ({ row, priority: score(row, row.phone ? phoneWords : words) }))
      .filter((hit) => hit.priority >= 0)
    if (!hits.length) return []
    hits.sort((a, b) => {
      const past = !!a.row.past
      const bucket = Number(past) - Number(!!b.row.past)
      const date = (a.row.startsAt ?? "").localeCompare(b.row.startsAt ?? "")
      return bucket || a.priority - b.priority || (past ? -date : date)
    })
    const rows = hits.slice(0, 6).map(({ row: { id, title, detail, address } }) => ({ kind, id, title, detail, address }))
    return [{ kind, total: hits.length, rows }]
  })
}
