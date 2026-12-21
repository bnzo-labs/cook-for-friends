/**
 * W4-24 seed: one believable student. A finished course with its certificate, a
 * course in progress (lesson 2 has a fake-provider video), an upcoming class with a
 * guest seat, a past class and two receipts. Fictional data, throwaway DB only.
 */
import { randomInt } from "node:crypto"
import type { Payload } from "payload"

import { makeCourse, makeLesson } from "./fixtures"
import { uid } from "./integration"
import { grantCourse, makeNamedCustomer, makePaidOrder, makeSeat } from "./portal-fixtures"

const HOUR = 3_600_000
const DAY = 24 * HOUR
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

type Copy = { fr: string; en: string }
type LessonCopy = { title: Copy; body: { fr: string[]; en: string[] }; isPreview?: boolean }

const FUNDAMENTALS: LessonCopy[] = [
  {
    title: { fr: "La pâte sucrée", en: "Sweet shortcrust" },
    isPreview: true,
    body: {
      fr: [
        "Sabler, fraiser, foncer.",
        "Travaillez le beurre froid dans la farine jusqu'à obtenir un sable fin. Ajoutez l'œuf, puis écrasez la pâte une seule fois sous la paume. Deux fois, et elle durcit.",
        "Laissez reposer une heure au froid avant d'étaler à trois millimètres.",
      ],
      en: [
        "Rub, smear, line.",
        "Work cold butter into the flour until it looks like fine sand. Add the egg, then smear the dough once under your palm. Twice, and it turns tough.",
        "Rest it for an hour in the fridge before rolling it out to three millimetres.",
      ],
    },
  },
  { title: { fr: "La crème pâtissière", en: "Pastry cream" }, body: { fr: ["Cuisson et texture."], en: ["Cooking and texture."] } },
  { title: { fr: "La pâte à choux", en: "Choux pastry" }, body: { fr: ["Dessécher et pocher."], en: ["Dry out and pipe."] } },
]

const CAKES: LessonCopy[] = [
  { title: { fr: "Le biscuit génoise", en: "Genoise sponge" }, body: { fr: ["Monter les œufs."], en: ["Whip the eggs."] }, isPreview: true },
  { title: { fr: "La crème au beurre", en: "Buttercream" }, body: { fr: ["Meringue suisse."], en: ["Swiss meringue."] } },
  { title: { fr: "Le montage", en: "Assembly" }, body: { fr: ["Niveler et lisser."], en: ["Level and smooth."] } },
]

const lexical = (paragraphs: string[]) => ({
  root: {
    type: "root",
    format: "" as const,
    indent: 0,
    version: 1,
    direction: "ltr" as const,
    children: paragraphs.map((text) => ({
      type: "paragraph",
      format: "",
      indent: 0,
      version: 1,
      direction: "ltr",
      children: [{ type: "text", text, format: 0, detail: 0, mode: "normal", style: "", version: 1 }],
    })),
  },
})

async function titledCourse(payload: Payload, format: "in_person" | "online", title: Copy, summary: Copy) {
  const course = await makeCourse(payload, format)
  const id = uid()
  const slugs = { fr: `demo-fr-${id}`, en: `demo-en-${id}` }
  for (const locale of ["fr", "en"] as const) {
    await payload.update({
      collection: "courses",
      id: course.id,
      locale,
      overrideAccess: true,
      data: { title: title[locale], summary: summary[locale], slug: slugs[locale] },
    })
  }
  return { ...course, title: title.fr, slugs }
}

async function addLessons(payload: Payload, courseId: number, copy: LessonCopy[]) {
  const ids: number[] = []
  for (const [order, l] of copy.entries()) {
    const lesson = await makeLesson(payload, courseId, order)
    for (const locale of ["fr", "en"] as const) {
      await payload.update({
        collection: "lessons",
        id: lesson.id,
        locale,
        overrideAccess: true,
        data: { title: l.title[locale], body: lexical(l.body[locale]), isPreview: l.isPreview ?? false },
      })
    }
    ids.push(lesson.id)
  }
  return ids
}

async function completeLessons(payload: Payload, customer: number, course: number, lessons: number[]) {
  for (const lesson of lessons) {
    await payload.create({
      collection: "lesson-progress",
      data: { customer, lesson, course, completed: true, completedAt: new Date().toISOString() },
      overrideAccess: true,
    })
  }
}

async function makeClass(payload: Payload, course: number, startsInHours: number) {
  const start = new Date(Date.now() + startsInHours * HOUR)
  return payload.create({
    collection: "sessions",
    data: {
      course,
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 3 * HOUR).toISOString(),
      capacity: 8,
      status: "scheduled",
      location: { name: "Atelier Cook for Friends", city: "Montréal" },
    },
    overrideAccess: true,
  })
}

export type PortalDemo = Awaited<ReturnType<typeof seedPortalDemo>>

export async function seedPortalDemo(payload: Payload) {
  const finished = await titledCourse(
    payload,
    "online",
    { fr: "Les bases de la pâtisserie", en: "Pastry fundamentals" },
    { fr: "Pâtes, crèmes et cuissons essentielles.", en: "Essential doughs, creams and bakes." },
  )
  const started = await titledCourse(
    payload,
    "online",
    { fr: "Gâteaux de fête", en: "Celebration cakes" },
    { fr: "Montage, glaçage et décor.", en: "Stacking, icing and decoration." },
  )
  const macarons = await titledCourse(
    payload,
    "in_person",
    { fr: "Macarons français", en: "French macarons" },
    { fr: "Coques lisses, garnitures franches.", en: "Smooth shells, bold fillings." },
  )
  const finishedLessons = await addLessons(payload, finished.id, FUNDAMENTALS)
  const startedLessons = await addLessons(payload, started.id, CAKES)
  await payload.update({
    collection: "lessons",
    id: startedLessons[1]!,
    overrideAccess: true,
    data: { video: { provider: "fake", assetId: `fakeasset_${uid()}`, playbackId: `fakeplay_${uid()}`, durationSec: 560, status: "ready" } },
  })

  const student = await makeNamedCustomer(payload, { firstName: "Maude", lastName: "Gélinas" })
  const guest = await makeNamedCustomer(payload, { firstName: "Théo", lastName: "Gélinas" })
  await grantCourse(payload, student.id, finished.id)
  await grantCourse(payload, student.id, started.id)
  await completeLessons(payload, student.id, finished.id, finishedLessons)
  await completeLessons(payload, student.id, started.id, startedLessons.slice(0, 1))
  const code = Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("")
  const certificate = await payload.create({
    collection: "certificates",
    data: {
      customer: student.id,
      course: finished.id,
      verificationCode: code,
      issuedAt: new Date().toISOString(),
      locale: "fr",
      customerNameSnapshot: "Maude Gélinas",
      courseTitleSnapshot: { fr: "Les bases de la pâtisserie", en: "Pastry fundamentals" },
    },
    overrideAccess: true,
  })

  const upcoming = await makeClass(payload, macarons.id, 9 * 24)
  const past = await makeClass(payload, macarons.id, -40 * 24)
  const order = await makePaidOrder(payload, student.id, macarons, {
    quantity: 2,
    sessionId: upcoming.id,
    total: 17246,
    paidAt: new Date(Date.now() - 3 * DAY),
    invoicePdfUrl: "https://invoice.example.com/demo.pdf",
  })
  const pastOrder = await makePaidOrder(payload, student.id, macarons, {
    sessionId: past.id,
    total: 8623,
    paidAt: new Date(Date.now() - 52 * DAY),
    invoicePdfUrl: "https://invoice.example.com/demo-past.pdf",
  })
  await makeSeat(payload, { sessionId: upcoming.id, customerId: student.id, orderId: order.id, index: 0 })
  await makeSeat(payload, { sessionId: upcoming.id, customerId: guest.id, orderId: order.id, index: 1, attendeeName: "Théo Gélinas" })
  await makeSeat(payload, { sessionId: past.id, customerId: student.id, orderId: pastOrder.id, index: 0 })

  return { student, finished, started, finishedLessons, startedLessons, certificate, code }
}
