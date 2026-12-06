import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * One screen of copy beside the 3D scene. Desktop: left column, scene on the
 * right. Phone: card pinned to the lower half, scene above it.
 */
export function Panel({ motion, align, children, wide = false }: { motion: boolean; align: "start" | "center" | "end"; children: ReactNode; wide?: boolean }) {
  return (
    <div
      className={cn(
        "flex px-[max(16px,env(safe-area-inset-left,0px))]",
        motion ? "min-h-[110vh] items-end pb-28 md:items-center md:pb-0" : "py-16",
        align === "start" && motion && "md:items-center",
      )}
    >
      <div
        className={cn(
          "mx-auto flex w-full max-w-6xl",
          motion ? "justify-start" : "justify-center",
        )}
      >
        <div
          className={cn(
            "flex w-full flex-col gap-5 rounded-card p-6 md:p-8",
            wide ? "max-w-3xl" : "max-w-md",
            motion && "bg-bg/80 shadow-card backdrop-blur-md md:bg-bg/70",
          )}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
