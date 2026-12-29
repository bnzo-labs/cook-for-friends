import { beforeEach, describe, expect, it, vi } from "vitest"

const headerList = vi.hoisted(() => ({ current: new Headers() }))
vi.mock("next/headers", () => ({ headers: async () => headerList.current }))
vi.mock("@/modules/identity", () => ({ isStaff: () => true }))
vi.mock("../../home/ClassPanel", () => ({ ClassPanel: () => null }))
vi.mock("../../home/panel-data", () => ({ loadClassPanel: vi.fn(), parseClassId: vi.fn() }))
vi.mock("@payloadcms/ui", () => ({ DefaultListView: () => null }))

import { isDrawer, payloadDrawerList, type ListProps } from "../list-context"

describe("drawers that pick a class", () => {
  beforeEach(() => {
    headerList.current = new Headers()
  })

  it("a page load is not a drawer", async () => {
    headerList.current = new Headers({ rsc: "1" })
    expect(await isDrawer()).toBe(false)
  })

  it("Payload's server function (a Next action) is a drawer", async () => {
    headerList.current = new Headers({ "next-action": "abc123" })
    expect(await isDrawer()).toBe(true)
  })

  it("hands Payload's own list only the props meant for the browser", () => {
    const props = {
      collectionSlug: "sessions",
      Table: "table",
      columnState: [],
      payload: { secret: "never" },
      user: { id: 1 },
      searchParams: {},
      i18n: {},
    } as unknown as ListProps
    const el = payloadDrawerList(props) as { props: Record<string, unknown> }
    expect(el.props).toMatchObject({ collectionSlug: "sessions", Table: "table" })
    for (const key of ["payload", "user", "searchParams", "i18n"]) expect(el.props).not.toHaveProperty(key)
  })
})
