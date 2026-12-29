/**
 * Rules for the Customers list. Pure: no database, no clock.
 * "Coming" and "Waiting" are about upcoming classes, the same rule as the Classes list (`class-rules`).
 */
export const CUSTOMER_FILTERS = ["all", "coming", "waiting"] as const
export type CustomerFilter = (typeof CUSTOMER_FILTERS)[number]

export type Person = { id: number; name: string; email: string }

const collator = new Intl.Collator("fr", { sensitivity: "base" })

/** Capitals and accents don't matter: "élodie" sits next to "Elodie". */
export function compareNames(a: string, b: string): number {
  return collator.compare(a, b)
}

/** By name, ignoring capitals and accents. People without a name come last, by email. */
export function comparePeople(a: Person, b: Person): number {
  if (!a.name !== !b.name) return a.name ? -1 : 1
  if (a.name) return compareNames(a.name, b.name) || compareNames(a.email, b.email) || a.id - b.id
  return compareNames(a.email, b.email) || a.id - b.id
}

export type WaitEntry = { customerId: number | null; email: string }

const norm = (email: string) => email.trim().toLowerCase()

/**
 * The customers that wait for a seat: those a waiting entry is linked to, and those whose email
 * is the entry's email, ignoring capitals (an entry has a customer only sometimes).
 */
export function waitingIds(people: readonly Person[], entries: readonly WaitEntry[]): Set<number> {
  const ids = new Set(entries.flatMap((e) => (e.customerId === null ? [] : [e.customerId])))
  const emails = new Set(entries.map((e) => norm(e.email)).filter(Boolean))
  return new Set(people.filter((p) => ids.has(p.id) || emails.has(norm(p.email))).map((p) => p.id))
}

export type NextClass = { classId: number; courseTitle: string; startsAt: string; day: string }

/** The soonest class of each customer, from their confirmed seats in upcoming classes. */
export function nextClassByCustomer(seats: readonly { customerId: number; cls: NextClass }[]): Map<number, NextClass> {
  const next = new Map<number, NextClass>()
  for (const s of seats) {
    const have = next.get(s.customerId)
    if (!have || s.cls.startsAt < have.startsAt) next.set(s.customerId, s.cls)
  }
  return next
}

/** Counts of the three filters, and the people of the current one, sorted. */
export function filterPeople<T extends Person>(
  all: readonly T[],
  coming: ReadonlySet<number>,
  waiting: ReadonlySet<number>,
  filter: CustomerFilter,
): { rows: T[]; counts: Record<CustomerFilter, number> } {
  const comingN = all.filter((p) => coming.has(p.id))
  const waitingN = all.filter((p) => waiting.has(p.id))
  const pick = filter === "coming" ? comingN : filter === "waiting" ? waitingN : all
  return { rows: pick.slice().sort(comparePeople), counts: { all: all.length, coming: comingN.length, waiting: waitingN.length } }
}
