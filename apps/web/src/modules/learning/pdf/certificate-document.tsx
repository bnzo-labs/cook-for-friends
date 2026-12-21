import { Circle, Document, Image, Page, StyleSheet, Svg, Text, View } from "@react-pdf/renderer"

import { CERTIFICATE_LOGO } from "./certificate-logo"

export type CertificateStrings = {
  title: string
  awardedTo: string
  forCompleting: string
  issuedOn: string
  codeLabel: string
  verifyAt: string
  issuer: string
}

export type CertificateDocumentProps = {
  customerName: string
  courseTitle: string
  verificationCode: string
  strings: CertificateStrings
}

// Built-in PDF fonts only (no runtime font fetch).
// A PDF cannot read CSS variables: these mirror `styles/tokens.css`. Update both together.
const INK = "#251a2c" // --brand-ink
const MUTED = "#655b6b" // --brand-muted
const PURPLE = "#73408d" // --brand-purple
const GOLD = "#e4a84a" // --brand-gold
const SKY = "#7cc0e7" // --brand-sky

const PAGE = { width: 841.89, height: 595.28 }
// Widest text that stays clear of the rings at the height it sits.
const NAME_WIDTH = 480
const COURSE_WIDTH = 420
// Longer names wrap to two lines; the smaller size keeps them inside NAME_WIDTH.
const LONG_NAME = 20

const s = StyleSheet.create({
  page: { padding: 52, backgroundColor: "#ffffff", fontFamily: "Helvetica", color: INK },
  rings: { position: "absolute", top: 0, left: 0 },
  logo: { width: 192, height: 84 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 38, color: PURPLE, marginTop: 34 },
  label: { fontSize: 13, color: MUTED, marginTop: 22 },
  name: { fontFamily: "Helvetica-Bold", fontSize: 44, marginTop: 4, maxWidth: NAME_WIDTH },
  course: { fontFamily: "Helvetica-Bold", fontSize: 24, marginTop: 4, maxWidth: COURSE_WIDTH },
  footer: { marginTop: "auto", maxWidth: COURSE_WIDTH },
  date: { fontSize: 13 },
  codeRow: { flexDirection: "row", alignItems: "baseline", marginTop: 10 },
  codeLabel: { fontSize: 10, color: MUTED, marginRight: 8 },
  code: { fontFamily: "Courier-Bold", fontSize: 14, letterSpacing: 1.5 },
  verify: { fontSize: 9, color: MUTED, marginTop: 6 },
})

// Drawn in page coordinates on a page-sized canvas, inside a `fixed` view: anything that
// reaches into the bottom padding in normal flow makes react-pdf add a second page.
const RING_CENTER = { x: 741, y: 494 }
const RINGS = [
  { r: 253, stroke: SKY },
  { r: 232, stroke: GOLD },
  { r: 211, stroke: PURPLE },
]

/** Names and titles wrap between words only. */
const keepWhole = (word: string) => [word]

/** Brand sheet: logo, left-aligned text, badge rings running off the corner. On-page twin: `CertificateSheet`. */
export function CertificateDocument(p: CertificateDocumentProps) {
  const { strings: t } = p
  return (
    <Document title={`${t.title} - ${p.verificationCode}`} author={t.issuer} creator={t.issuer}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <View fixed style={s.rings}>
          <Svg width={PAGE.width} height={PAGE.height} viewBox={`0 0 ${PAGE.width} ${PAGE.height}`}>
            {RINGS.map((ring) => (
              <Circle key={ring.r} cx={RING_CENTER.x} cy={RING_CENTER.y} r={ring.r} fill="none" stroke={ring.stroke} strokeWidth={11.5} />
            ))}
          </Svg>
        </View>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt; the issuer is in the document metadata */}
        <Image style={s.logo} src={CERTIFICATE_LOGO} />
        <Text style={s.title}>{t.title}</Text>
        <Text style={s.label}>{t.awardedTo}</Text>
        <Text style={p.customerName.length > LONG_NAME ? [s.name, { fontSize: 34 }] : s.name} hyphenationCallback={keepWhole}>{p.customerName}</Text>
        <Text style={[s.label, { marginTop: 16 }]}>{t.forCompleting}</Text>
        <Text style={s.course} hyphenationCallback={keepWhole}>{p.courseTitle}</Text>
        <View style={s.footer}>
          <Text style={s.date}>{t.issuedOn}</Text>
          <View style={s.codeRow}>
            <Text style={s.codeLabel}>{t.codeLabel}</Text>
            <Text style={s.code}>{p.verificationCode}</Text>
          </View>
          <Text style={s.verify}>{t.verifyAt}</Text>
        </View>
      </Page>
    </Document>
  )
}
