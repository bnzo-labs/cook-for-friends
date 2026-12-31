import * as React from "react"

import { cn } from "@/lib/utils"

export interface FormFieldProps {
  id: string
  label: string
  help?: string
  error?: string
  className?: string
  /**
   * `site`: the booking form's look (needs classes.css): label above, the error under the field, then the help.
   * Without it the field keeps the shared utility look other forms rely on.
   */
  look?: "site"
  /** Render the control; receives the ids/aria wiring to spread on it. */
  children: (control: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => React.ReactNode
}

/** Label above, help text, error in danger colour, wired with aria-describedby. */
export function FormField({ id, label, help, error, className, look, children }: FormFieldProps) {
  const helpId = help ? `${id}-help` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, helpId].filter(Boolean).join(" ") || undefined
  const control = children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })

  if (look === "site") {
    return (
      <div className={cn("cls-field", className)}>
        <label htmlFor={id}>{label}</label>
        {control}
        {error ? (
          <p id={errorId} className="cls-error">
            {error}
          </p>
        ) : null}
        {help ? (
          <p id={helpId} className="cls-hint">
            {help}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>
      {control}
      {help ? (
        <p id={helpId} className="text-sm text-fg-muted">
          {help}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
