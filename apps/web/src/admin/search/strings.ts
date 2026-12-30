import type { Lang } from "../frame/strings"

export const words = (lang: Lang) =>
  lang === "en"
    ? {
        label: "Search customers, orders, classes and courses",
        short: "Search",
        clear: "Clear",
        hint: "⌘K or /",
        empty: "Type at least two characters of a name, email, phone, order number or class.",
        loading: "Searching…",
        failed: "Search failed. Try again.",
        none: "No matches.",
        results: "Search results",
        count: (n: number) => (n === 1 ? "1 result" : `${n} results`),
      }
    : {
        label: "Buscar clientes, pedidos, clases y cursos",
        short: "Buscar",
        clear: "Borrar",
        hint: "⌘K o /",
        empty: "Escribe al menos dos caracteres de un nombre, correo, teléfono, número de pedido o clase.",
        loading: "Buscando…",
        failed: "No se pudo buscar. Inténtalo de nuevo.",
        none: "Sin coincidencias.",
        results: "Resultados de búsqueda",
        count: (n: number) => (n === 1 ? "1 resultado" : `${n} resultados`),
      }
