/** Words for the Classes and Waitlist lists. Admin languages: Spanish (default) and English. */
import type { Lang } from "../frame/strings"
import type { ClassStatus } from "./class-rules"
import type { ClassFilter } from "./class-rules"
import type { EntryStatus, WaitlistFilter } from "./waitlist-data"

type ListWords = {
  classesTitle: string
  waitlistTitle: string
  filtersLabel: string
  classFilter: Record<ClassFilter, string>
  classEmpty: Record<ClassFilter, string>
  classNote: Partial<Record<ClassFilter, string>>
  classStatus: Record<ClassStatus, string>
  waitFilter: Record<WaitlistFilter, string>
  waitEmpty: Record<WaitlistFilter, string>
  waitNote: Partial<Record<WaitlistFilter, string>>
  entryStatus: Record<EntryStatus, string>
  date: string
  time: string
  course: string
  seatsTaken: string
  seatsOf: (n: number, c: number) => string
  seatsOfLong: (n: number, c: number) => string
  left: string
  leftCount: (n: number) => string
  status: string
  person: string
  classDate: string
  since: string
  openEntry: (who: string) => string
  openEntryShort: string
  listError: string
  pageOf: (from: number, to: number, total: number) => string
  pagination: string
  prevPage: string
  nextPage: string
  tableCaption: (title: string, filter: string) => string
  waitingCount: (n: number) => string
}

const es: ListWords = {
  classesTitle: "Clases",
  waitlistTitle: "Lista de espera",
  filtersLabel: "Mostrar",
  classFilter: { upcoming: "Próximas", slow: "Se llenan despacio", waiting: "Con gente en espera", past: "Pasadas", cancelled: "Canceladas" },
  classEmpty: {
    upcoming: "No hay clases próximas. Usa «Añadir clase» para planear una.",
    slow: "Todas las clases próximas tienen al menos la mitad de las plazas ocupadas.",
    waiting: "Nadie espera una plaza.",
    past: "Todavía no hay clases pasadas.",
    cancelled: "No se ha cancelado ninguna clase.",
  },
  classNote: { slow: "Menos de la mitad de las plazas están ocupadas." },
  classStatus: { cancelled: "Cancelada", completed: "Terminada", full: "Completa", slow: "Se llena despacio", open: "Programada" },
  waitFilter: { waiting: "En espera", notified: "Avisadas", all: "Todas" },
  waitEmpty: {
    waiting: "Nadie espera una plaza.",
    notified: "No se ha avisado a nadie todavía.",
    all: "Todavía no hay nadie en la lista de espera.",
  },
  waitNote: {
    notified: "Personas a las que se avisó por correo de que hay una plaza. La primera que pague se queda con ella.",
  },
  entryStatus: { waiting: "En espera", notified: "Avisada por correo", converted: "Compró su plaza", expired: "Caducada", removed: "Retirada" },
  date: "Fecha",
  time: "Hora",
  course: "Clase",
  seatsTaken: "Plazas ocupadas",
  seatsOf: (n, c) => `${n} de ${c}`,
  seatsOfLong: (n, c) => `${n} de ${c} plazas ocupadas`,
  left: "Libres",
  leftCount: (n) => `${n} ${n === 1 ? "libre" : "libres"}`,
  status: "Estado",
  person: "Persona",
  classDate: "Fecha de la clase",
  since: "En espera desde",
  openEntry: (who) => `Abrir la inscripción, ${who}`,
  openEntryShort: "Abrir la inscripción",
  listError: "No se pudo cargar la lista. Inténtalo de nuevo.",
  pageOf: (from, to, total) => `${from}–${to} de ${total}`,
  pagination: "Páginas",
  prevPage: "Anterior",
  nextPage: "Siguiente",
  tableCaption: (title, filter) => `${title}: ${filter}`,
  waitingCount: (n) => `${n} en espera`,
}

const en: ListWords = {
  classesTitle: "Classes",
  waitlistTitle: "Waitlist",
  filtersLabel: "Show",
  classFilter: { upcoming: "Upcoming", slow: "Filling slowly", waiting: "With people waiting", past: "Past", cancelled: "Cancelled" },
  classEmpty: {
    upcoming: "No upcoming class. Use Add class to plan one.",
    slow: "Every upcoming class is at least half full.",
    waiting: "Nobody is waiting for a seat.",
    past: "No past class yet.",
    cancelled: "No class has been cancelled.",
  },
  classNote: { slow: "Less than half of the seats are taken." },
  classStatus: { cancelled: "Cancelled", completed: "Completed", full: "Full", slow: "Filling slowly", open: "Scheduled" },
  waitFilter: { waiting: "Waiting", notified: "Emailed", all: "All" },
  waitEmpty: {
    waiting: "Nobody is waiting for a seat.",
    notified: "Nobody has been emailed yet.",
    all: "Nobody has joined a waitlist yet.",
  },
  waitNote: {
    notified: "People who were emailed that a seat is free. The first one to pay gets it.",
  },
  entryStatus: { waiting: "Waiting", notified: "Emailed", converted: "Bought a seat", expired: "Expired", removed: "Removed" },
  date: "Date",
  time: "Time",
  course: "Class",
  seatsTaken: "Seats taken",
  seatsOf: (n, c) => `${n} of ${c}`,
  seatsOfLong: (n, c) => `${n} of ${c} seats taken`,
  left: "Left",
  leftCount: (n) => `${n} left`,
  status: "Status",
  person: "Person",
  classDate: "Class date",
  since: "Waiting since",
  openEntry: (who) => `Open entry, ${who}`,
  openEntryShort: "Open entry",
  listError: "The list could not be loaded. Try again.",
  pageOf: (from, to, total) => `${from}–${to} of ${total}`,
  pagination: "Pages",
  prevPage: "Previous",
  nextPage: "Next",
  tableCaption: (title, filter) => `${title}: ${filter}`,
  waitingCount: (n) => `${n} waiting`,
}

export const listWords = (lang: Lang): ListWords => (lang === "en" ? en : es)
