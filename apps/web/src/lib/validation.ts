export type ValidationContext = { required?: boolean; req?: { i18n?: { language?: string } } }

export function message(ctx: ValidationContext, es: string, en: string, fr: string): string {
  const lang = ctx.req?.i18n?.language
  return lang === "es" ? es : lang === "en" ? en : fr
}

export function validateInteger(min: number) {
  return (value: unknown, ctx: ValidationContext = {}): true | string => {
    if (value == null || value === "") {
      return ctx.required ? message(ctx, "Este campo es obligatorio", "This field is required", "Ce champ est obligatoire") : true
    }
    if (typeof value !== "number" || !Number.isInteger(value)) {
      return message(ctx, "Introduce un número entero", "Integer required", "Nombre entier requis")
    }
    if (value < min) return message(ctx, `Debe ser ≥ ${min}`, `Must be ≥ ${min}`, `Doit être ≥ ${min}`)
    return true
  }
}
