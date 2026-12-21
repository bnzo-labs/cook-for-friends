import Image from "next/image"
import { getTranslations } from "next-intl/server"

import { BrandRings } from "@/components/layout/BrandRings"
import { cn } from "@/lib/utils"
import type { Locale } from "@/modules/_shared"
import { verifyCertificate } from "@/modules/learning"

import { formatOrderDate } from "../format"

export interface CertificateSheetProps {
  verificationCode: string
  courseTitle: string
  issuedAt: string
  locale: Locale
  className?: string
}

/**
 * Small render of the real certificate: same composition as the PDF
 * (`modules/learning/pdf/certificate-document.tsx`), keep the two in step.
 * Type is sized in container units, so it scales like a printed sheet.
 * Hidden from assistive tech: every caller prints the same facts as text.
 */
export async function CertificateSheet({ verificationCode, courseTitle, issuedAt, locale, className }: CertificateSheetProps) {
  const [t, snapshot] = await Promise.all([
    getTranslations({ locale, namespace: "learning.certificate" }),
    verifyCertificate(verificationCode),
  ])
  return (
    <div aria-hidden="true" data-certificate-preview className={cn("@container w-full select-none", className)}>
      <div className="relative flex aspect-[297/210] flex-col overflow-hidden rounded-sheet bg-surface p-[6cqw] leading-tight shadow-raised ring-1 ring-border">
        <BrandRings className="absolute -bottom-[19cqw] -right-[19cqw] size-[62cqw]" />
        <Image src="/brand/logo-horizontal-color.png" alt="" width={640} height={280} sizes="120px" className="h-[10cqw] w-auto self-start" />
        <p className="mt-[5cqw] font-display text-[4.6cqw] font-medium text-primary">{t("title")}</p>
        {snapshot ? (
          <>
            <p className="mt-[3cqw] text-[2.4cqw] text-fg-muted">{t("awardedTo")}</p>
            <p className="line-clamp-1 max-w-[58cqw] font-display text-[5.4cqw] font-medium text-fg">{snapshot.customerName}</p>
          </>
        ) : null}
        <p className="mt-[1.6cqw] text-[2.4cqw] text-fg-muted">{t("forCompleting")}</p>
        <p className="line-clamp-2 max-w-[50cqw] font-display text-[3.2cqw] font-medium text-fg">{courseTitle}</p>
        <p className="mt-auto text-[2.2cqw] text-fg-muted">{t("issuedOn", { date: formatOrderDate(issuedAt, locale) })}</p>
      </div>
    </div>
  )
}
