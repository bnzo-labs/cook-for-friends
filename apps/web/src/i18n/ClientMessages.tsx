import { NextIntlClientProvider } from "next-intl"
import { getMessages } from "next-intl/server"
import type catalog from "./messages/fr.json"

// Nested providers replace messages. Keep each boundary around its consumers,
// leaving server translations and the surrounding navigation independent.
const scopes = {
  navigation: ({ layout, ui }: typeof catalog) => ({
    layout: {
      nav: layout.nav,
      locale: layout.locale,
      open_menu: layout.open_menu,
      mobile_nav_label: layout.mobile_nav_label,
      menu_title: layout.menu_title,
      menu_description: layout.menu_description,
    },
    ui: { close: ui.close },
  }),
  account: ({ portal }: typeof catalog) => ({ portal: { error: portal.error, loading: portal.loading } }),
  profile: ({ portal }: typeof catalog) => ({ portal: { profile: portal.profile } }),
  lesson: ({ portal }: typeof catalog) => ({ portal: { player: portal.player, comments: portal.comments } }),
  sessions: ({ portal }: typeof catalog) => ({ portal: { sessions: { cancel: portal.sessions.cancel } } }),
  login: ({ auth }: typeof catalog) => ({ auth: { login: auth.login } }),
  verify: ({ auth }: typeof catalog) => ({ auth: { verify: auth.verify } }),
  cart: ({ storefront, errors }: typeof catalog) => ({ storefront: { booking: storefront.booking }, errors }),
  cancelled: ({ storefront: { booking } }: typeof catalog) => ({
    storefront: {
      booking: {
        cancelled_releasing: booking.cancelled_releasing,
        cancelled_released: booking.cancelled_released,
        cancelled_release_failed: booking.cancelled_release_failed,
      },
    },
  }),
  // The booking sheet beside the class list: seats, guests, checkout answers and the waitlist form.
  classSheet: ({ storefront, errors, ui }: typeof catalog) => ({
    storefront: {
      booking: storefront.booking,
      waitlist: storefront.waitlist,
      sheet: storefront.sheet,
      home: {
        places_one: storefront.home.places_one,
        places_other: storefront.home.places_other,
        places_few_one: storefront.home.places_few_one,
        places_few_other: storefront.home.places_few_other,
        full: storefront.home.full,
      },
    },
    errors,
    ui: { close: ui.close },
  }),
  waitlist: ({ storefront }: typeof catalog) => ({ storefront: { waitlist: storefront.waitlist } }),
  cakeQuote: ({ quotes }: typeof catalog) => ({ quotes: { form: quotes.form, errors: quotes.errors } }),
  desserts: ({ storefront }: typeof catalog) => ({ storefront: { desserts: storefront.desserts } }),
  remove: ({ storefront }: typeof catalog) => ({ storefront: { waitlist: { remove: storefront.waitlist.remove } } }),
}

export async function ClientMessages({
  locale,
  scope,
  children,
}: {
  locale: string
  scope: keyof typeof scopes
  children: React.ReactNode
}) {
  const messages = await getMessages({ locale }) as typeof catalog
  return (
    <NextIntlClientProvider locale={locale} messages={scopes[scope](messages)}>
      {children}
    </NextIntlClientProvider>
  )
}
