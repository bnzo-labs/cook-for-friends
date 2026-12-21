import { DownloadSimple } from "@phosphor-icons/react/dist/ssr"
import { getTranslations } from "next-intl/server"

import { CertificateSheet } from "@/components/portal/certificate/CertificateSheet"
import { formatOrderDate } from "@/components/portal/format"
import { Button } from "@/components/ui/button"
import type { Locale } from "@/modules/_shared"
import type { CertificateView } from "@/modules/learning"

import { certificatePdfHref } from "./certificate-link"

export interface CertificateCardProps {
  certificate: CertificateView
  locale: Locale
  /** `secondary` when another action on the page is the main next step. */
  action?: "primary" | "secondary"
}

/** DESIGN_SPEC CertificateCard: the sheet itself, then course, date, code and download. */
export async function CertificateCard({ certificate, locale, action = "primary" }: CertificateCardProps) {
  const t = await getTranslations({ locale, namespace: "portal.player" })
  return (
    <section
      aria-labelledby="certificate-card-heading"
      data-certificate-card
      className="@container"
    >
      <div className="grid items-center gap-7 rounded-card bg-surface-muted p-5 @md:p-7 @lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <CertificateSheet
          verificationCode={certificate.verificationCode}
          courseTitle={certificate.courseTitle}
          issuedAt={certificate.issuedAt}
          locale={locale}
          className="max-w-md"
        />
        <div className="flex min-w-0 flex-col items-start gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="certificate-card-heading" className="font-display text-xl font-medium leading-tight text-fg">
              {t("certificate_heading")}
            </h2>
            <p className="font-medium text-fg">{certificate.courseTitle}</p>
            <p className="text-sm text-fg-muted">{t("certificate_issued", { date: formatOrderDate(certificate.issuedAt, locale) })}</p>
          </div>
          <p className="text-sm text-fg-muted">
            {t("certificate_code")}
            <span className="block font-mono text-base tracking-wider text-fg">{certificate.verificationCode}</span>
          </p>
          <Button asChild variant={action} className="h-auto min-h-11 whitespace-normal py-2">
            <a href={certificatePdfHref(certificate.id, locale)} download data-certificate-download>
              <DownloadSimple aria-hidden="true" size={20} />
              {t("certificate_download")}
            </a>
          </Button>
        </div>
      </div>
    </section>
  )
}
