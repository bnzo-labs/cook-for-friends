"use client"

import { useRef, type RefObject } from "react"
import { Dialog } from "radix-ui"
import "./confirm-dialog.css"

export type ConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** One paragraph per entry. Say exactly what will happen. */
  lines: string[]
  confirmLabel: string
  /** The safe choice. It takes focus when the dialog opens. */
  keepLabel: string
  /** Cancel and refund are destructive. Handing over is not. */
  tone: "danger" | "neutral"
  pending: boolean
  pendingLabel: string
  error?: string | null
  reloadLabel: string
  closeLabel: string
  onConfirm: () => void
  /** Where focus goes on close: the button that opened the dialog, or what replaces it. */
  returnFocus: RefObject<HTMLElement | null>
}

/** Confirmation for staff actions in the admin. Styled with the admin's own tokens (see confirm-dialog.css). */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { open, onOpenChange, title, lines, confirmLabel, keepLabel, tone, pending, pendingLabel, error, reloadLabel, closeLabel, onConfirm, returnFocus } = props
  const keep = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  // While the action runs the dialog can't be dismissed: the outcome is still unknown.
  const guard = (event: Event) => { if (pending) event.preventDefault() }
  return (
    <Dialog.Root open={open} onOpenChange={next => { if (!pending) onOpenChange(next) }}>
      <Dialog.Portal>
        <Dialog.Overlay className="cff-confirm__overlay" />
        <Dialog.Content
          className="cff-confirm" data-tone={tone}
          onOpenAutoFocus={event => { event.preventDefault(); (keep.current ?? close.current)?.focus() }}
          onCloseAutoFocus={event => { event.preventDefault(); returnFocus.current?.focus() }}
          onEscapeKeyDown={guard} onInteractOutside={guard} onPointerDownOutside={guard}
        >
          <Dialog.Title className="cff-confirm__title">{title}</Dialog.Title>
          <Dialog.Description asChild>
            {/* After a failure the outcome is unknown, so the promises give way to the error. */}
            {error
              ? <p role="alert" className="cff-confirm__error">{error}</p>
              : <div className="cff-confirm__body">{lines.map(line => <p key={line}>{line}</p>)}</div>}
          </Dialog.Description>
          <div className="cff-confirm__actions">
            {error ? <>
              <button type="button" ref={close} className="cff-confirm__btn" onClick={() => onOpenChange(false)}>{closeLabel}</button>
              <button type="button" className="cff-confirm__btn" data-variant="primary" onClick={() => window.location.reload()}>
                {reloadLabel}
              </button>
            </> : <>
              <button type="button" ref={keep} className="cff-confirm__btn" disabled={pending} onClick={() => onOpenChange(false)}>
                {keepLabel}
              </button>
              {/* aria-disabled, not disabled: a disabled button would drop focus out of the dialog. */}
              <button
                type="button" className="cff-confirm__btn" data-variant={tone === "danger" ? "danger" : "primary"}
                aria-disabled={pending} data-pending={pending || undefined}
                onClick={() => { if (!pending) onConfirm() }}
              >
                {pending ? <><span className="cff-confirm__spinner" aria-hidden="true" />{pendingLabel}</> : confirmLabel}
              </button>
            </>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
