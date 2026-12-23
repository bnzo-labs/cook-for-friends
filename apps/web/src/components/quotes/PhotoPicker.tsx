"use client"

import type { ChangeEvent } from "react"
import { useTranslations } from "next-intl"
import { Camera, X } from "@phosphor-icons/react/dist/ssr"

import { FormField } from "@/components/portal/FormField"
import { cn } from "@/lib/utils"

import type { usePhotoList } from "./use-photo-list"

export interface PhotoPickerProps {
  max: number
  list: ReturnType<typeof usePhotoList>
  /** Server refusal for the photos field, already translated. */
  error?: string
  onPick: () => void
}

/** File input (camera or gallery on phones) with previews and a remove button per photo. */
export function PhotoPicker({ max, list, error, onPick }: PhotoPickerProps) {
  const t = useTranslations("quotes.form")
  const { photos, processing, notice } = list

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    // Allow picking the same file again after removing it.
    event.target.value = ""
    if (files.length === 0) return
    onPick()
    void list.add(files)
  }

  return (
    <div className="flex flex-col gap-3">
      <FormField id="cake-photos" label={t("photos")} help={t("photos_help", { max })} error={error}>
        {(c) => (
          <div className="flex">
            {/* The real input stays in the page (keyboard, screen reader) and is only hidden visually.
                It is never disabled: a full list shows a message instead, so focus always has a target. */}
            <input
              {...c}
              name="photos"
              type="file"
              accept="image/*"
              multiple
              onChange={onChange}
              className="peer sr-only"
            />
            <label
              htmlFor={c.id}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-control border border-border bg-surface-muted px-4 text-base font-medium text-fg",
                "transition-[border-color] duration-(--duration-fast) ease-out hover:border-fg-subtle",
                "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus",
                "peer-aria-invalid:border-danger peer-aria-invalid:peer-focus-visible:outline-danger",
              )}
            >
              <Camera className="size-5" aria-hidden="true" />
              {t("photos_add")}
            </label>
          </div>
        )}
      </FormField>

      {notice ? (
        <p role="alert" data-photo-notice className="text-sm font-medium text-danger">
          {notice.type === "too_many"
            ? t("photos_too_many", { max })
            : t("photos_unreadable", { name: notice.name })}
        </p>
      ) : null}
      {processing > 0 ? (
        <p role="status" className="text-sm text-fg-muted">
          {t("photos_processing")}
        </p>
      ) : null}

      {photos.length > 0 ? (
        <ul className="flex flex-wrap gap-3" data-photo-list>
          {photos.map((photo) => (
            <li key={photo.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
              <img
                src={photo.url}
                alt={t("photo_alt", { name: photo.label })}
                width={96}
                height={96}
                className="size-24 rounded-control border border-border object-cover"
              />
              <button
                type="button"
                onClick={() => list.remove(photo.id)}
                aria-label={t("photo_remove", { name: photo.label })}
                className="absolute -right-2 -top-2 inline-flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus"
              >
                <span className="inline-flex size-7 items-center justify-center rounded-full border border-border bg-surface text-fg shadow-card">
                  <X className="size-4" aria-hidden="true" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
