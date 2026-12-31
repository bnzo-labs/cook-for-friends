import { getTranslations } from "next-intl/server"

import { listCustomerCertificates } from "@/modules/learning"
import type { ID, Locale } from "@/modules/_shared"

import { formatOrderDate } from "../format"
import { CertificateCard } from "./CertificateCard"

export interface CertificatesSectionProps {
  customerId: ID
  locale: Locale
}

/** History `#certificates`: one card per issued certificate. Nothing at all while the person has none. */
export async function CertificatesSection({ customerId, locale }: CertificatesSectionProps) {
  const [t, certificates] = await Promise.all([
    getTranslations({ locale, namespace: "portal.history" }),
    listCustomerCertificates(customerId, locale),
  ])
  if (certificates.length === 0) return null
  return (
    <section id="certificates" aria-labelledby="certificates-heading" data-certificates-slot className="acc-section">
      <h2 id="certificates-heading" className="acc-h2">
        {t("certificates_label")}
      </h2>
      <ul className="divide-y divide-border border-y border-border">
        {certificates.map((c) => (
          <CertificateCard
            key={String(c.id)}
            locale={locale}
            certificate={{ id: String(c.id), courseTitle: c.courseTitle, issuedAt: c.issuedAt, verificationCode: c.verificationCode }}
            labels={{
              issuedOn: t("certificates.issued_on", { date: formatOrderDate(c.issuedAt, locale) }),
              codeLabel: t("certificates.code_label"),
              download: t("certificates.download"),
              downloadAria: t("certificates.download_aria", { course: c.courseTitle }),
            }}
          />
        ))}
      </ul>
    </section>
  )
}
