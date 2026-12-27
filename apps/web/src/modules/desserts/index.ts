import { orders } from "./collections/orders"
import { flavours, desserts } from "./collections/catalogue"
import { settings } from "./collections/settings"

export const dessertsCollections = [flavours, desserts, orders]
export const dessertsGlobals = [settings]
export { availableDates, inDeliveryArea, type BookedCounts } from "./schedule"
export { getDesserts, getDessertSettings } from "./view"
export { seedDesserts } from "./seed"
export type { Schedule } from "./schedule"
export type Availability = ReturnType<typeof import("./schedule").availableDates>
export type PublicDessert = Awaited<ReturnType<typeof import("./view").getDesserts>>[number]
export type PublicDessertSettings = Awaited<ReturnType<typeof import("./view").getDessertSettings>>
export { getBookedCounts } from "./reservations"
export { dessertCheckout, CheckoutError } from "./checkout"
export { isDessertEvent, prepareDessertEvent } from "./payment"
export { withOrderAdmin } from "./orderAdmin"
export { getBookedCountsFor } from "./own-reservation"
export { getUpcomingDessertOrders, type UpcomingDessertOrder } from "./upcoming"
export { getLatestOrderState, type LatestOrderState } from "./latest-order"
export { getDessertConfirmation, type DessertConfirmation } from "./confirmation"
