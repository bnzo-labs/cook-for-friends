import Link from "next/link"

import type { Lang, Strings } from "../frame/strings"
import { formatTime, monthDay, weekdayShort } from "./format"
import type { NeedItem } from "./needs"
import { dayKeyOf } from "./week"

type Line = { key: string; href: string; what: string; more: string }

/** One line per matter, with one quiet detail. */
export function needLines(items: NeedItem[], admin: string, t: Strings, lang: Lang, classHref: (id: number) => string): Line[] {
  return items.map((item): Line => {
    switch (item.kind) {
      case "refund":
        return {
          key: `refund-${item.enrollmentId}`,
          href: `${admin}/collections/enrollments/${item.enrollmentId}`,
          what: t.refundFailed,
          more: t.refundDetail(item.orderNumber),
        }
      case "refunds":
        return {
          key: "refunds",
          href: `${admin}/collections/enrollments?where[status][equals]=cancelled&where[cancellationOutcome][equals]=refund`,
          what: t.refundsMany(item.count),
          more: t.refundsManyDetail,
        }
      case "waitlistRest":
        return {
          key: "waitlist-rest",
          href: `${admin}/collections/waitlist-entries?where[status][equals]=waiting`,
          what: t.waitlistRest(item.count),
          more: t.waitlistRestDetail,
        }
      case "stripes":
        return {
          key: "stripes",
          href: `${admin}/collections/courses?where[and][0][status][equals]=published&where[and][1][stripeSyncStatus][equals]=error`,
          what: t.stripeMany(item.count),
          more: t.stripeDetail,
        }
      case "waitlist": {
        const day = dayKeyOf(item.startsAt)
        return {
          key: `waitlist-${item.classId}`,
          href: classHref(item.classId),
          what: t.waitlistLine(item.free, item.waiting),
          more: `${item.courseTitle}, ${weekdayShort(day, lang)} ${monthDay(day, lang)}, ${formatTime(item.startsAt, lang)}`,
        }
      }
      case "stripe":
        return {
          key: `stripe-${item.courseId}`,
          href: `${admin}/collections/courses/${item.courseId}`,
          what: t.stripeLine(item.title),
          more: t.stripeDetail,
        }
      case "comments":
        return {
          key: "comments",
          href: `${admin}/collections/comments?where[status][equals]=pending`,
          what: t.commentsLine(item.count),
          more: t.commentsDetail,
        }
    }
  })
}

export function NeedsYou({ lines, failed, t }: { lines: Line[]; failed: boolean; t: Strings }) {
  return (
    <section className="cff-needs" aria-labelledby="cff-needs-h">
      <h2 id="cff-needs-h" tabIndex={-1}>
        {t.needsYou}
      </h2>
      {failed ? <p role="alert" className="cff-error">{t.needsPartError}</p> : null}
      {lines.length ? (
        <ul>
          {lines.map((line) => (
            <li key={line.key}>
              <Link href={line.href} prefetch={false}>
                <b>{line.what}</b>
                <span>{line.more}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : failed ? null : (
        <p>{t.nothingNow}</p>
      )}
    </section>
  )
}
