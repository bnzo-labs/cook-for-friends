import { afterEach, expect, it, vi } from "vitest"
import { getPrivacyPageHref, PRIVACY_SLUGS } from "./privacy-page"

const find = vi.hoisted(() => vi.fn())
vi.mock("./payload", () => ({ getPayload: async () => ({ find }) }))

afterEach(() => {
  vi.restoreAllMocks()
  find.mockReset()
})

it.each(["fr", "en"] as const)("checks only the published %s slug", async (locale) => {
  const slug = PRIVACY_SLUGS[locale]
  find.mockResolvedValue({ docs: [{ slug }] })
  expect(await getPrivacyPageHref(locale)).toBe(`/${locale}/${slug}`)
  expect(find).toHaveBeenCalledWith(expect.objectContaining({
    collection: "pages",
    locale,
    fallbackLocale: false,
    where: { and: [{ _status: { equals: "published" } }, { slug: { equals: slug } }] },
  }))
})

it("omits missing pages and mismatched translations", async () => {
  find.mockResolvedValueOnce({ docs: [] }).mockResolvedValueOnce({ docs: [{ slug: PRIVACY_SLUGS.fr }] })
  expect(await getPrivacyPageHref("fr")).toBeNull()
  expect(await getPrivacyPageHref("en")).toBeNull()
})

it("logs a failed read and leaves the footer usable", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  const error = new Error("Read failed")
  find.mockRejectedValue(error)
  expect(await getPrivacyPageHref("fr")).toBeNull()
  expect(log).toHaveBeenCalledWith(expect.any(String), "fr", error)
})
