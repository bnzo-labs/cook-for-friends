import type { DefaultServerCellComponentProps, Field } from "payload"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { Courses } from "../../modules/catalog/collections/courses"
import { Sessions } from "../../modules/catalog/collections/sessions"
import { Orders } from "../../modules/commerce/collections/orders"
import { MoneyCell as CatalogMoney } from "../../modules/catalog/admin/MoneyCell"
import { MoneyCell as CommerceMoney } from "../../modules/commerce/admin/MoneyCell"
import { DateCell } from "./DateCell"
import { StatusPillCell } from "./StatusPillCell"

function fieldsByName(fields: Field[]): Field[] {
  return fields.flatMap((field): Field[] => {
    if (field.type === "tabs") return field.tabs.flatMap(tab => fieldsByName(tab.fields))
    return [field, ...("fields" in field ? fieldsByName(field.fields) : [])]
  })
}

it.each([
  [Sessions, { course: "Course", startsAt: "Start", endsAt: "End", capacity: "Capacity" }, ["Scheduled", "Cancelled", "Completed"]],
  [Courses, { title: "Title", format: "Format", priceDollars: "Price" }, ["Draft", "Published", "Archived"]],
  [Orders, { number: "Number", email: "Email", total: "Total", paidAt: "Paid at" }, ["Pending", "Paid", "Refunded", "Partially refunded", "Cancelled"]],
] as const)("uses English labels and status options for $0.slug", (collection, labels, options) => {
  const fields = fieldsByName(collection.fields)
  const find = (name: string) => fields.find(field => "name" in field && field.name === name)
  for (const [name, en] of Object.entries({ ...labels, status: "Status" })) {
    expect(find(name)).toMatchObject({ label: { en } })
  }
  expect(find("status")).toMatchObject({ options: options.map(en => ({ label: { en } })) })
})

it("uses the field's own option label before the shared words", () => {
  const field = { options: [{ value: "cancelled", label: { es: "Cancelado", en: "Cancelled (order)" } }] }
  const cell = (language: string) =>
    renderToStaticMarkup(StatusPillCell({ cellData: "cancelled", i18n: { language }, field } as unknown as DefaultServerCellComponentProps))
  expect(cell("es")).toContain(">Cancelado<")
  expect(cell("en")).toContain(">Cancelled (order)<")
})

it("keeps the link to the record when the status is the first column", () => {
  const props = {
    cellData: "pending",
    i18n: { language: "en" },
    link: true,
    collectionSlug: "comments",
    rowData: { id: 7 },
    payload: { config: { routes: { admin: "/admin" } } },
  } as unknown as DefaultServerCellComponentProps
  const html = renderToStaticMarkup(StatusPillCell(props))
  expect(html).toContain('href="/admin/collections/comments/7"')
  expect(html).toContain(">Pending<")
  expect(renderToStaticMarkup(StatusPillCell({ ...props, link: false } as DefaultServerCellComponentProps))).not.toContain("<a")
})

it.each([
  ["en", "en-CA", "Scheduled", "Published", "Paid"],
  ["es", "es-419", "Programada", "Publicado", "Pagado"],
])("renders list cells in %s", (language, locale, scheduled, published, paid) => {
  const props = (cellData: unknown) => ({ cellData, i18n: { language } }) as DefaultServerCellComponentProps
  for (const [value, label] of Object.entries({ scheduled, published, paid })) {
    expect(renderToStaticMarkup(StatusPillCell(props(value)))).toContain(`>${label}<`)
  }
  const date = new Date("2026-12-09T02:00:00Z")
  const markup = renderToStaticMarkup(DateCell(props(date.toISOString())))
  for (const part of ["weekday", "month"]) {
    expect(markup).toContain(date.toLocaleString(locale, { timeZone: "America/Toronto", [part]: "short" }))
  }
  for (const cell of [CatalogMoney, CommerceMoney]) {
    expect(renderToStaticMarkup(cell(props(4500)))).toContain(
      (45).toLocaleString(locale, { style: "currency", currency: "CAD" }),
    )
  }
})
