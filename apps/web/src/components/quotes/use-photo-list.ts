"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { shrinkPhoto } from "./shrink-photo"

export type PickedPhoto = { id: string; file: File; url: string; label: string }
export type PhotoNotice = { type: "too_many" } | { type: "unreadable"; name: string } | null

/**
 * Photos chosen for the request: shrunk in the browser, previewed, removable.
 * A photo the browser can't decode is reported in `notice`; nothing else is touched.
 */
export function usePhotoList(max: number, budget: number) {
  const [photos, setPhotos] = useState<PickedPhoto[]>([])
  const [processing, setProcessing] = useState(0)
  const [notice, setNotice] = useState<PhotoNotice>(null)
  // Refs keep the limit exact when several picks overlap.
  const taken = useRef(0)
  const list = useRef<PickedPhoto[]>([])
  const urls = useRef(new Set<string>())

  useEffect(() => {
    const live = urls.current
    return () => live.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  const add = useCallback(
    async (files: File[]) => {
      setNotice(null)
      const room = Math.max(0, max - taken.current)
      const accepted = files.slice(0, room)
      if (files.length > accepted.length) setNotice({ type: "too_many" })
      taken.current += accepted.length
      setProcessing((n) => n + accepted.length)
      for (const original of accepted) {
        try {
          const file = await shrinkPhoto(original, budget)
          const url = URL.createObjectURL(file)
          urls.current.add(url)
          const photo = { id: crypto.randomUUID(), file, url, label: original.name || file.name }
          list.current = [...list.current, photo]
          setPhotos(list.current)
        } catch {
          taken.current -= 1
          setNotice({ type: "unreadable", name: original.name || "photo" })
        } finally {
          setProcessing((n) => n - 1)
        }
      }
    },
    [max, budget],
  )

  const remove = useCallback((id: string) => {
    setNotice(null)
    const gone = list.current.find((p) => p.id === id)
    if (!gone) return
    URL.revokeObjectURL(gone.url)
    urls.current.delete(gone.url)
    taken.current -= 1
    list.current = list.current.filter((p) => p.id !== id)
    setPhotos(list.current)
  }, [])

  const reset = useCallback(() => {
    urls.current.forEach((url) => URL.revokeObjectURL(url))
    urls.current.clear()
    taken.current = 0
    list.current = []
    setPhotos([])
    setNotice(null)
  }, [])

  return { photos, processing, notice, add, remove, reset }
}
