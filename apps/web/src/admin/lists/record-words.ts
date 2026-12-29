/** Words for the Orders and Customers lists and their panels. Admin languages: Spanish (default) and English. */
import type { Lang } from "../frame/strings"
import type { CustomerFilter } from "./customer-rules"
import type { OrderFilter, OrderStatusWord } from "./order-rules"

type SeatState = "cancelled" | "refunded"

export type RecordWords = {
  ordersTitle: string
  orderFilter: Record<OrderFilter, string>
  orderEmpty: Record<OrderFilter, string>
  orderNote: Partial<Record<OrderFilter, string>>
  orderStatus: Record<OrderStatusWord, string>
  number: string
  customer: string
  bought: string
  classDate: string
  seats: string
  total: string
  status: string
  ordered: string
  seatCount: (n: number) => string
  orderPanel: string
  orderHeading: (n: string) => string
  email: string
  phone: string
  time: string
  people: string
  seatState: Record<SeatState, string>
  refunds: string
  refundLine: (amount: string, date: string) => string
  kept: string
  openOrder: string
  receipt: string
  orderNotFound: { title: string; body: string; failedTitle: string; failedBody: string }

  customersTitle: string
  customerFilter: Record<CustomerFilter, string>
  customerEmpty: Record<CustomerFilter, string>
  orders: string
  nextClass: string
  customerPanel: string
  dietary: string
  comingUp: string
  nothingPlanned: string
  seatsLine: (n: number) => string
  waitingState: { waiting: string; notified: string }
  noOrderYet: string
  latestOrders: (shown: number, total: number) => string
  refundedOf: (word: string, amount: string) => string
  openCustomer: string
  customerNotFound: { title: string; body: string; failedTitle: string; failedBody: string }
}

const es: RecordWords = {
  ordersTitle: "Pedidos",
  orderFilter: { all: "Todos", paid: "Pagados", refunded: "Reembolsados" },
  orderEmpty: { all: "Todavía no hay pedidos.", paid: "Ningún pedido pagado.", refunded: "No se ha reembolsado ningún pedido." },
  orderNote: { refunded: "Incluye los reembolsos parciales." },
  orderStatus: { pending: "Pendiente", paid: "Pagado", refunded: "Reembolsado", partial: "Reembolso parcial", cancelled: "Cancelado" },
  number: "Número",
  customer: "Cliente",
  bought: "Compra",
  classDate: "Fecha de la clase",
  seats: "Plazas",
  total: "Total",
  status: "Estado",
  ordered: "Pedido el",
  seatCount: (n) => `${n} ${n === 1 ? "plaza" : "plazas"}`,
  orderPanel: "Detalle del pedido",
  orderHeading: (n) => `Pedido ${n}`,
  email: "Correo",
  phone: "Teléfono",
  time: "Hora",
  people: "Plazas",
  seatState: { cancelled: "Anulada", refunded: "Reembolsada" },
  refunds: "Reembolsos",
  refundLine: (amount, date) => `${amount}, ${date}`,
  kept: "Cobrado tras los reembolsos",
  openOrder: "Abrir el pedido",
  receipt: "Ver el recibo",
  orderNotFound: {
    title: "No encontramos este pedido",
    body: "Puede que se haya eliminado o que el enlace sea incorrecto.",
    failedTitle: "Detalle del pedido",
    failedBody: "No se pudo cargar este pedido. Inténtalo de nuevo.",
  },

  customersTitle: "Clientes",
  customerFilter: { all: "Todos", coming: "Vienen a una clase", waiting: "Esperan una plaza" },
  customerEmpty: { all: "Todavía no hay clientes.", coming: "Nadie tiene una clase próxima.", waiting: "Nadie espera una plaza." },
  orders: "Pedidos",
  nextClass: "Próxima clase",
  customerPanel: "Detalle del cliente",
  dietary: "Alimentación",
  comingUp: "Próximamente",
  nothingPlanned: "Nada previsto.",
  seatsLine: (n) => `${n} ${n === 1 ? "plaza" : "plazas"}`,
  waitingState: { waiting: "Espera una plaza", notified: "Avisada por correo de que hay una plaza" },
  noOrderYet: "Todavía sin pedidos.",
  latestOrders: (shown, total) => `Los últimos ${shown} de ${total}`,
  refundedOf: (word, amount) => `${word} ${amount}`,
  openCustomer: "Abrir el cliente",
  customerNotFound: {
    title: "No encontramos este cliente",
    body: "Puede que se haya eliminado o que el enlace sea incorrecto.",
    failedTitle: "Detalle del cliente",
    failedBody: "No se pudo cargar este cliente. Inténtalo de nuevo.",
  },
}

const en: RecordWords = {
  ordersTitle: "Orders",
  orderFilter: { all: "All", paid: "Paid", refunded: "Refunded" },
  orderEmpty: { all: "No order yet.", paid: "No paid order.", refunded: "No order has been refunded." },
  orderNote: { refunded: "Includes partial refunds." },
  orderStatus: { pending: "Pending", paid: "Paid", refunded: "Refunded", partial: "Partially refunded", cancelled: "Cancelled" },
  number: "Number",
  customer: "Customer",
  bought: "Bought",
  classDate: "Class date",
  seats: "Seats",
  total: "Total",
  status: "Status",
  ordered: "Ordered",
  seatCount: (n) => `${n} ${n === 1 ? "seat" : "seats"}`,
  orderPanel: "Order details",
  orderHeading: (n) => `Order ${n}`,
  email: "Email",
  phone: "Phone",
  time: "Time",
  people: "Seats",
  seatState: { cancelled: "Cancelled", refunded: "Refunded" },
  refunds: "Refunds",
  refundLine: (amount, date) => `${amount}, ${date}`,
  kept: "Kept after refunds",
  openOrder: "Open order",
  receipt: "View receipt",
  orderNotFound: {
    title: "We can't find this order",
    body: "It may have been deleted, or the link is wrong.",
    failedTitle: "Order details",
    failedBody: "This order could not be loaded. Try again.",
  },

  customersTitle: "Customers",
  customerFilter: { all: "All", coming: "Coming to a class", waiting: "Waiting for a seat" },
  customerEmpty: { all: "No customer yet.", coming: "Nobody has an upcoming class.", waiting: "Nobody is waiting for a seat." },
  orders: "Orders",
  nextClass: "Next class",
  customerPanel: "Customer details",
  dietary: "Dietary",
  comingUp: "Coming up",
  nothingPlanned: "Nothing planned.",
  seatsLine: (n) => `${n} ${n === 1 ? "seat" : "seats"}`,
  waitingState: { waiting: "Waiting for a seat", notified: "Emailed that a seat is free" },
  noOrderYet: "No order yet.",
  latestOrders: (shown, total) => `Latest ${shown} of ${total}`,
  refundedOf: (word, amount) => `${word} ${amount}`,
  openCustomer: "Open customer",
  customerNotFound: {
    title: "We can't find this customer",
    body: "They may have been deleted, or the link is wrong.",
    failedTitle: "Customer details",
    failedBody: "This customer could not be loaded. Try again.",
  },
}

export const recordWords = (lang: Lang): RecordWords => (lang === "en" ? en : es)

/** Money is whole cents in CAD, written the same in both admin languages: "$1,230.00". */
const moneyFormat = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2 })
export const money = (cents: number): string => moneyFormat.format(cents / 100)
