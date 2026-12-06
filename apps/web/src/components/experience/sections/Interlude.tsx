import { forwardRef, type ReactNode } from "react"

import { cn } from "@/lib/utils"

/** Transition beat (the cut, the rewind): one line of type over the scene. */
export const Interlude = forwardRef<HTMLElement, { id: string; motion: boolean; height: string; children: ReactNode }>(
  function Interlude({ id, motion, height, children }, ref) {
    return (
      <section ref={ref} id={id} className={cn("relative", motion ? height : "py-20")}>
        <div className={cn("flex justify-center px-[max(16px,env(safe-area-inset-left,0px))]", motion && "sticky top-0 h-screen items-start pt-[14vh]")}>
          <div className="max-w-3xl text-center">{children}</div>
        </div>
      </section>
    )
  },
)
