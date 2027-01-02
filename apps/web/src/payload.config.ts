import path from "node:path"
import { fileURLToPath } from "node:url"
import { buildConfig } from "payload"
import { postgresAdapter } from "@payloadcms/db-postgres"
import { resendAdapter } from "@payloadcms/email-resend"
import { s3Storage } from "@payloadcms/storage-s3"
import { lexicalEditor } from "@payloadcms/richtext-lexical"
import { es } from "@payloadcms/translations/languages/es"
import { en } from "@payloadcms/translations/languages/en"

import { locales, defaultLocale } from "./i18n/locales"
import { env, clientEnv } from "./lib/env"
import { jobsRunAccess } from "./lib/jobs-access"
import { buildAllowedOrigins } from "./lib/allowed-origins"
import { withFormChrome, withHiddenApiTab } from "./admin/forms/withFormChrome"

// Module collections — W1-02 populates these
import { catalogCollections, catalogGlobals } from "./modules/catalog"
import { identityCollections } from "./modules/identity"
import { accessCollections } from "./modules/access"
import { commerceCollections, commerceJobTasks } from "./modules/commerce"
import { schedulingCollections, schedulingJobTasks } from "./modules/scheduling"
import { learningCollections } from "./modules/learning"
import { videoCollections } from "./modules/video"
import { dessertsCollections, dessertsGlobals, withOrderAdmin } from "./modules/desserts"
import { quotesCollections, quotesGlobals, quotesJobTasks, photoPrefix } from "./modules/quotes"
import { notificationsCollections, notificationsJobTasks } from "./modules/notifications"

const dirname = path.dirname(fileURLToPath(import.meta.url))

export default buildConfig({
  // -------------------------------------------------------------------------
  // Admin
  // -------------------------------------------------------------------------
  admin: {
    // Generator writes app/(payload)/admin/importMap.js (Payload default); baseDir resolves custom component paths like "/modules/...".
    importMap: { baseDir: path.resolve(dirname) },
    /** Staff auth collection — owned by the identity module (CONTRACT §3.2). */
    user: "users",
    meta: {
      titleSuffix: "— Cook for Friends Admin",
    },
    // CFF brand: custom Logo + Icon (W4-17)
    components: {
      graphics: {
        Logo: "@/admin/Logo#Logo",
        Icon: "@/admin/Icon#Icon",
      },
      // W6-02: calendar frame — menu, top bar (with "Add class"), phone bottom bar.
      Nav: "@/admin/frame/AdminNav#AdminNav",
      header: ["@/admin/frame/AdminHeader#AdminHeader"],
      views: {
        dashboard: { Component: "@/admin/home/HomeView#HomeView" },
        revenue: { Component: "@/admin/revenue/RevenueView#RevenueView", path: "/revenue" },
        more: { Component: "@/admin/frame/MoreView#MoreView", path: "/more" },
        prep: { Component: "/modules/desserts/PrepView#PrepView", path: "/dessert-prep" },
      },
    },
    // Note: sidebar grouping is configured per-collection via admin.group
    // (e.g. catalogGroup, salesGroup). No top-level groups array in Payload 3.
  },

  // -------------------------------------------------------------------------
  // Collections (all modules)
  // -------------------------------------------------------------------------
  collections: [
    ...catalogCollections,
    ...identityCollections,
    ...accessCollections,
    ...commerceCollections,
    ...schedulingCollections,
    ...learningCollections,
    ...videoCollections,
    ...notificationsCollections,
    ...quotesCollections,
    ...dessertsCollections.map(withOrderAdmin),
  ].map(withFormChrome),

  // Globals (catalog owns site-settings + cancellation-policy)
  globals: [...catalogGlobals, ...quotesGlobals, ...dessertsGlobals].map(withHiddenApiTab),

  // -------------------------------------------------------------------------
  // Jobs Queue — modules export `<module>JobTasks`. No autoRun (serverless):
  // the Cloudflare cron worker drives GET /api/cron/jobs. Run endpoint is staff only.
  // -------------------------------------------------------------------------
  jobs: {
    tasks: [...notificationsJobTasks, ...commerceJobTasks, ...schedulingJobTasks, ...quotesJobTasks],
    access: { run: jobsRunAccess },
  },

  // -------------------------------------------------------------------------
  // Editor
  // -------------------------------------------------------------------------
  editor: lexicalEditor(),

  // -------------------------------------------------------------------------
  // i18n — Admin UI languages
  // -------------------------------------------------------------------------
  // Admin UI languages: Spanish (default for owner) + English.
  // Content localization (fr/en storefront) is separate — see `localization` below.
  i18n: {
    supportedLanguages: { es, en },
    fallbackLanguage: "es",
    // Override the "Locale:" label shown next to the locale switcher button.
    // The default Payload string is "Locale" — we want "Content language" / "Idioma del contenido".
    translations: {
      // creatingNewLabel is the title of a new record ("New class"): what is being created, no gender.
      en: { general: { locale: "Content language", creatingNewLabel: "New {{label}}" } },
      es: { general: { locale: "Idioma del contenido", creatingNewLabel: "Crear {{label}}" } },
    },
  },

  // -------------------------------------------------------------------------
  // Localization (content)
  // -------------------------------------------------------------------------
  localization: {
    locales: locales.map((code) => ({
      code,
      // Payload 3.x reads label[currentLanguage] — must be a Record, not a plain string.
      // Label shown in the admin locale switcher — keyed on admin UI language.
      // "Idioma del contenido" is surfaced via the locale selector UI label.
      label: code === "fr"
        ? { fr: "Français", en: "French", es: "Francés" }
        : { fr: "Anglais", en: "English", es: "Inglés" },
    })),
    defaultLocale,
    fallback: true,
  },

  // -------------------------------------------------------------------------
  // Database — Neon Postgres via @payloadcms/db-postgres
  // -------------------------------------------------------------------------
  db: postgresAdapter({
    pool: {
      connectionString: env.DATABASE_URL,
    },
    migrationDir: "./src/migrations",
    /**
     * push: false in staging and production.
     * Migrations must be committed and run via `pnpm payload migrate`.
     * push is opt-in (PAYLOAD_DB_PUSH=1), never implied by NODE_ENV: a dev-mode
     * boot against the shared Neon `dev` branch recreated enums (dropping
     * migration-added values) and wrote a batch -1 row into payload_migrations,
     * which makes `payload migrate` prompt and hang in CI. Use it only against a
     * throwaway local database, never staging/production/shared dev.
     */
    push: process.env.PAYLOAD_DB_PUSH === "1",
  }),

  // -------------------------------------------------------------------------
  // Email — Resend via @payloadcms/email-resend
  // -------------------------------------------------------------------------
  email: resendAdapter({
    defaultFromAddress: env.EMAIL_FROM,
    defaultFromName: env.EMAIL_FROM_NAME,
    apiKey: env.RESEND_API_KEY,
  }),

  // -------------------------------------------------------------------------
  // Storage — Cloudflare R2 via @payloadcms/storage-s3
  // R2 bucket is PRIVATE. Media is served through Payload's access-controlled route.
  // -------------------------------------------------------------------------
  plugins: [
    s3Storage({
      collections: {
        // `media` is owned by the catalog module (W1-02).
        media: { disableLocalStorage: true },
        "cake-request-photos": { disableLocalStorage: true, prefix: photoPrefix },
      },
      bucket: env.R2_BUCKET,
      config: {
        credentials: {
          accessKeyId: env.R2_ACCESS_KEY_ID,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY,
        },
        region: "auto",
        endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        // Force path-style for R2 compatibility
        forcePathStyle: false,
      },
    }),
  ],

  // -------------------------------------------------------------------------
  // G-2 (W4-03c) + W4-16: restrict Payload cookie auth to known origins.
  // Without this, config.csrf=[] and Payload accepts cookie auth from ANY Origin.
  // SameSite=Lax provides a first layer, but on a Shopify-subdomain deployment
  // the store's scripts are same-site and could drive Payload REST with the
  // customer/staff cookie. NEXT_PUBLIC_SITE_URL is validated in env.ts.
  //
  // W4-16: allowlist now includes Vercel system env aliases and
  // CSRF_ALLOWED_ORIGINS so that the founder alias
  // (cook-for-friends.vercel.app) is accepted alongside the primary
  // Vercel-auth-protected URL. buildAllowedOrigins() returns [] when
  // NEXT_PUBLIC_SITE_URL is HTTP (CI/local), preserving the W4-12 behaviour.
  // -------------------------------------------------------------------------
  csrf: buildAllowedOrigins(),

  // -------------------------------------------------------------------------
  // Secret
  // -------------------------------------------------------------------------
  secret: env.PAYLOAD_SECRET,

  // -------------------------------------------------------------------------
  // TypeScript output path
  // -------------------------------------------------------------------------
  typescript: {
    outputFile: "./src/payload-types.ts",
  },

  // -------------------------------------------------------------------------
  // GraphQL — disabled until needed
  // -------------------------------------------------------------------------
  graphQL: {
    disable: true,
  },
})
