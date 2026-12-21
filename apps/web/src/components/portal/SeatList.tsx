import type { Locale } from "@/modules/_shared"

import type { SeatRow } from "./data"
import { SeatCard } from "./SeatCard"
import type { CancelContext } from "./sessions/types"

export interface SeatListProps {
  seats: SeatRow[]
  locale: Locale
  label: string
  cancel?: CancelContext
  /** `h2` when the list sits directly under the page title. */
  itemHeading?: "h2" | "h3"
}

export function SeatList({ seats, locale, label, cancel, itemHeading }: SeatListProps) {
  return (
    <ol aria-label={label} className="divide-y divide-border border-y border-border">
      {seats.map((seat) => (
        <SeatCard key={String(seat.enrollmentId)} seat={seat} locale={locale} cancel={cancel} heading={itemHeading} />
      ))}
    </ol>
  )
}
