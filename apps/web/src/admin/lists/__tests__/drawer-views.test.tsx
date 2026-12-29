import { describe, expect, it, vi } from "vitest"

const headerList = vi.hoisted(() => ({ current: new Headers() }))
vi.mock("next/headers", () => ({ headers: async () => headerList.current }))
vi.mock("next/navigation", () => ({ redirect: vi.fn(() => { throw new Error("redirected") }), useSearchParams: () => new URLSearchParams() }))
vi.mock("@/modules/identity", () => ({ isStaff: () => true }))
vi.mock("../../home/ClassPanel", () => ({ ClassPanel: () => null, PanelHead: () => null, PanelMissing: () => null, PANEL_HEADING: "h" }))
vi.mock("../../home/panel-data", () => ({ loadClassPanel: vi.fn(), isNotFound: () => false }))
const DefaultListView = vi.hoisted(() => () => null)
vi.mock("@payloadcms/ui", () => ({ DefaultListView }))

import { CustomersListView } from "../CustomersListView"
import type { ListProps } from "../list-context"
import { OrdersListView } from "../OrdersListView"

const props = { collectionSlug: "x", Table: "table", payload: { secret: "never" }, user: { id: 1 }, searchParams: {}, i18n: {} } as unknown as ListProps

describe("drawers that pick an order or a customer", () => {
  it.each([
    ["orders", OrdersListView],
    ["customers", CustomersListView],
  ] as const)("%s: a drawer gets Payload's own list, so picking still works", async (_name, View) => {
    headerList.current = new Headers({ "next-action": "abc123" })
    const el = (await View(props)) as { type: unknown; props: Record<string, unknown> }
    expect(el.type).toBe(DefaultListView)
    expect(el.props).toMatchObject({ collectionSlug: "x", Table: "table" })
    for (const key of ["payload", "user", "searchParams", "i18n"]) expect(el.props).not.toHaveProperty(key)
  })

  it.each([
    ["orders", OrdersListView],
    ["customers", CustomersListView],
  ] as const)("%s: signed out on a page load leads to the login page", async (_name, View) => {
    headerList.current = new Headers()
    const signedOut = { payload: { config: { routes: { admin: "/admin" } } }, user: null, searchParams: {} } as unknown as ListProps
    await expect(View(signedOut)).rejects.toThrow("redirected")
  })
})
