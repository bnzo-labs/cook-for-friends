import type { CollectionConfig, FieldAccess, PayloadRequest, Validate, Where } from "payload"

import { isAdmin, isCustomerUser, isStaff, isStaffField, isStaffOrAdmin } from "@/modules/identity"
import { COMMENT_MAX_LENGTH } from "../comments/constants"
import { notifyAuthorOnApproval, stampModerator } from "../comments/server/moderation"
import { learningGroup } from "../labels"

export { COMMENT_MAX_LENGTH }

/** Replies are one level deep: a parent must not itself have a parent. */
export async function validateParent(
  value: unknown,
  { req }: { req: PayloadRequest },
): Promise<true | string> {
  if (value === null || value === undefined) return true
  const id = typeof value === "object" ? (value as { id: string | number }).id : (value as string | number)
  try {
    const parent = await req.payload.findByID({ collection: "comments", id, depth: 0, req, overrideAccess: true })
    if (parent?.parent) return "Une seule réponse de niveau / Replies are one level only"
    return true
  } catch (err) {
    req.payload.logger.warn({ err, parentId: id }, "comments.parent validation: lookup failed")
    return "Commentaire parent introuvable / Parent comment not found"
  }
}

/**
 * `comments` — lesson comments with staff moderation. CONTRACT §3.6.
 * Access §3.7: public reads approved; customer creates + reads approved and
 * own; staff moderate; admin CRUD.
 */
/** Field read: staff, or the customer who wrote the comment. */
const readAuthor: FieldAccess = ({ req, doc }) => {
  if (isStaff(req.user)) return true
  if (!isCustomerUser(req.user) || !req.user || !doc) return false
  const c = (doc as { customer?: unknown }).customer
  const id = c && typeof c === "object" ? (c as { id?: unknown }).id : c
  return id !== undefined && id !== null && String(id) === String(req.user.id)
}

export const Comments: CollectionConfig = {
  slug: "comments",
  labels: {
    singular: { fr: "Commentaire", en: "Comment", es: "Comentario" },
    plural: { fr: "Commentaires", en: "Comments", es: "Comentarios" },
  },
  admin: {
    defaultColumns: ["body", "status", "lesson", "customer", "createdAt"],
    listSearchableFields: ["body"],
    description: {
      fr: "Modération : ouvrez l’onglet « En attente », puis passez le statut à Approuvé ou Rejeté. Approuver envoie un courriel à l’auteur·e.",
      en: "Moderation: open the “Waiting” tab, then set the status to Approved or Rejected. Approving emails the author.",
      es: "Moderación: abre la pestaña «En espera» y cambia el estado a Aprobado o Rechazado. Al aprobar, se envía un correo a quien lo escribió.",
    },
    group: learningGroup,
  },
  access: {
    read: ({ req }) => {
      if (isStaff(req.user)) return true
      const approved: Where = { status: { equals: "approved" } }
      if (isCustomerUser(req.user) && req.user) {
        return { or: [approved, { customer: { equals: req.user.id } }] }
      }
      return approved
    },
    create: ({ req }) => isCustomerUser(req.user) || isStaff(req.user),
    update: isStaffOrAdmin,
    delete: isAdmin,
  },
  defaultSort: "-createdAt",
  hooks: {
    beforeChange: [stampModerator],
    afterChange: [notifyAuthorOnApproval],
    beforeValidate: [
      // A customer always posts as themselves; status is forced by field access.
      ({ data, req, operation }) => {
        if (operation === "create" && isCustomerUser(req.user) && req.user) {
          return { ...data, customer: req.user.id }
        }
        return data
      },
    ],
  },
  fields: [
    { name: "lesson", type: "relationship", relationTo: "lessons", required: true, index: true, label: { fr: "Leçon", en: "Lesson", es: "Lección" } },
    // W4-03b (W3-10 L-7): REST `GET /api/comments/:id` is public for approved comments; the
    // author id is staff-or-self only (portal listing never exposes it either).
    {
      name: "customer",
      type: "relationship",
      relationTo: "customers",
      required: true,
      index: true,
      access: { read: readAuthor },
      label: { fr: "Client", en: "Customer", es: "Cliente" },
    },
    { name: "body", type: "textarea", required: true, maxLength: COMMENT_MAX_LENGTH, label: { fr: "Texte", en: "Text", es: "Texto" } },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "pending",
      index: true,
      label: { fr: "Statut", en: "Status", es: "Estado" },
      access: { create: isStaffField, update: isStaffField },
      admin: { components: { Cell: "/admin/cells/StatusPillCell#StatusPillCell" } },
      options: [
        { value: "pending", label: { fr: "En attente", en: "Waiting", es: "En espera" } },
        { value: "approved", label: { fr: "Approuvé", en: "Approved", es: "Aprobado" } },
        { value: "rejected", label: { fr: "Rejeté", en: "Rejected", es: "Rechazado" } },
      ],
    },
    {
      name: "moderatedBy",
      type: "relationship",
      relationTo: "users",
      label: { fr: "Modéré par", en: "Moderated by", es: "Moderado por" },
      access: { read: isStaffField, create: isStaffField, update: isStaffField },
    },
    {
      name: "parent",
      type: "relationship",
      relationTo: "comments",
      label: { fr: "Réponse à", en: "Reply to", es: "Respuesta a" },
      validate: ((v, { req }) => validateParent(v, { req })) as Validate,
    },
    // Declared exactly as Payload adds it on its own (date, indexed, hidden on the form, no bulk edit)
    // so the database does not change; only the label and the list cell are ours.
    {
      name: "createdAt",
      type: "date",
      index: true,
      label: { fr: "Date", en: "Date", es: "Fecha" },
      admin: {
        disableBulkEdit: true,
        hidden: true,
        components: { Cell: "/admin/cells/ValueCells#CreatedCell" },
      },
    },
  ],
}
