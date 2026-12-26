import type Stripe from "stripe"

/** GST/QST from `total_details.breakdown` (expanded on demand). Tax off → 0. */
export async function readTaxes(session: Stripe.Checkout.Session, client: () => Stripe) {
  const total = Number(session.total_details?.amount_tax ?? 0)
  if (total === 0) return { gst: 0, qst: 0, total: 0 }
  let breakdown = session.total_details?.breakdown
  if (!breakdown) {
    const full = await client().checkout.sessions.retrieve(session.id, { expand: ["total_details.breakdown"] })
    breakdown = full.total_details?.breakdown
  }
  let qst = 0
  for (const t of breakdown?.taxes ?? []) {
    const rate = t.rate as Stripe.TaxRate
    const label = `${rate?.tax_type ?? ""} ${rate?.display_name ?? ""}`.toLowerCase()
    if (/qst|tvq/.test(label)) qst += Number(t.amount)
  }
  return { gst: total - qst, qst, total }
}
