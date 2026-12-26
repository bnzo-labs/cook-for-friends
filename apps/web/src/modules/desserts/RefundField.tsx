import type { UIFieldServerProps } from "payload"
import { isStaff } from "@/modules/identity"
import { RefundButton } from "./RefundButton"

export function RefundField({ id, data, req, i18n }: UIFieldServerProps & { id?: string | number }) {
  if (!id || !isStaff(req.user)) return null
  const retry = data?.status === "cancelled" && data.total > 0
  if (!retry && data?.status !== "paid" && data?.status !== "ready") return null
  return <RefundButton id={Number(id)} number={data.number} retry={retry} lang={i18n.language === "en" ? "en" : "es"} />
}
