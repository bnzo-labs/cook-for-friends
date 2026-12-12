import { DownloadSimple } from "@phosphor-icons/react/dist/ssr"

import { Button } from "@/components/ui/button"
import type { Locale } from "@/modules/_shared"

import { CertificateSheet } from "../certificate/CertificateSheet"

export type CertificateCardData = {
  id: string
  courseTitle: string
  issuedAt: string
  verificationCode: string
}

export interface CertificateCardProps {
  certificate: CertificateCardData
  locale: Locale
  labels: {
    issuedOn: string
    codeLabel: string
    download: string
    downloadAria: string
  }
}

/** DESIGN_SPEC CertificateCard: small sheet, course, issue date, verification code, PDF download. */
export function CertificateCard({ certificate, locale, labels }: CertificateCardProps) {
  return (
    <li
      data-certificate-card
      data-certificate-id={certificate.id}
      className="grid items-center gap-6 py-7 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-8"
    >
      <CertificateSheet
        verificationCode={certificate.verificationCode}
        courseTitle={certificate.courseTitle}
        issuedAt={certificate.issuedAt}
        locale={locale}
        className="max-w-xs"
      />
      <div className="flex min-w-0 flex-col items-start gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="font-display text-lg font-medium leading-tight text-fg">{certificate.courseTitle}</h3>
          <p className="text-sm text-fg-muted">
            <time dateTime={certificate.issuedAt}>{labels.issuedOn}</time>
          </p>
          <p className="text-sm text-fg-muted">
            {labels.codeLabel}{" "}
            <code className="break-all font-mono text-fg" data-certificate-code>{certificate.verificationCode}</code>
          </p>
        </div>
        <Button asChild variant="secondary" size="sm">
          <a
            href={`/api/certificates/${certificate.id}/pdf?locale=${locale}`}
            aria-label={labels.downloadAria}
            data-certificate-download
          >
            <DownloadSimple aria-hidden="true" size={18} />
            {labels.download}
          </a>
        </Button>
      </div>
    </li>
  )
}
