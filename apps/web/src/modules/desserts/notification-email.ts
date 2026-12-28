export function notificationEmail(email?: string | null, contact?: string | null) {
  return email?.trim() || contact?.trim() || null
}
