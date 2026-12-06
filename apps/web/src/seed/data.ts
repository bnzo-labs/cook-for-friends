/**
 * Seed content — fictional data only (public repo). Emails use @example.com.
 * Every customer-facing string exists in FR and EN.
 */
export type Localized<T = string> = { fr: T; en: T }

export const staffSeed = [
  { email: "admin@example.com", name: "Admin Démo", role: "admin" as const },
  { email: "staff@example.com", name: "Personnel Démo", role: "staff" as const },
]

export type InPersonSeed = {
  slug: Localized
  title: Localized
  summary: Localized
  description: Localized
  level: "beginner" | "intermediate" | "advanced"
  durationMinutes: number
  price: number
  sessions: { daysFromNow: number; hour: number; capacity: number }[]
}

export const inPersonCourses: InPersonSeed[] = [
  {
    slug: { fr: "macarons-francais", en: "french-macarons" },
    title: { fr: "Macarons français", en: "French macarons" },
    summary: {
      fr: "Maîtrisez la meringue italienne et le macaronage.",
      en: "Master Italian meringue and macaronage.",
    },
    description: {
      fr: "Un atelier de trois heures pour réussir des coques lisses et des garnitures gourmandes.",
      en: "A three-hour workshop to bake smooth shells and generous fillings.",
    },
    level: "intermediate",
    durationMinutes: 180,
    price: 9500,
    sessions: [
      { daysFromNow: 14, hour: 18, capacity: 8 },
      { daysFromNow: 21, hour: 13, capacity: 8 },
      { daysFromNow: 28, hour: 18, capacity: 1 },
    ],
  },
  {
    slug: { fr: "pain-au-levain", en: "sourdough-bread" },
    title: { fr: "Pain au levain", en: "Sourdough bread" },
    summary: {
      fr: "Du levain à la miche dorée, étape par étape.",
      en: "From starter to golden loaf, step by step.",
    },
    description: {
      fr: "Apprenez à nourrir un levain, façonner et cuire un pain croustillant.",
      en: "Learn to feed a starter, shape and bake a crusty loaf.",
    },
    level: "beginner",
    durationMinutes: 240,
    price: 11000,
    sessions: [
      { daysFromNow: 10, hour: 9, capacity: 10 },
      { daysFromNow: 17, hour: 9, capacity: 10 },
      { daysFromNow: 24, hour: 9, capacity: 6 },
    ],
  },
]

export type OnlineSeed = {
  slug: Localized
  title: Localized
  summary: Localized
  description: Localized
  level: "beginner" | "intermediate" | "advanced"
  price: number
  lessons: { title: Localized; body: Localized; isPreview: boolean; durationSec: number }[]
}

export const onlineCourses: OnlineSeed[] = [
  {
    slug: { fr: "bases-de-la-patisserie", en: "pastry-fundamentals" },
    title: { fr: "Les bases de la pâtisserie", en: "Pastry fundamentals" },
    summary: { fr: "Pâtes, crèmes et cuissons essentielles.", en: "Essential doughs, creams and bakes." },
    description: {
      fr: "Un cours en ligne pour bâtir des fondations solides.",
      en: "An online course to build solid foundations.",
    },
    level: "beginner",
    price: 4900,
    lessons: [
      { title: { fr: "La pâte sucrée", en: "Sweet shortcrust" }, body: { fr: "Sabler, fraiser, foncer.", en: "Rub, smear, line." }, isPreview: true, durationSec: 540 },
      { title: { fr: "La crème pâtissière", en: "Pastry cream" }, body: { fr: "Cuisson et texture.", en: "Cooking and texture." }, isPreview: false, durationSec: 620 },
      { title: { fr: "La pâte à choux", en: "Choux pastry" }, body: { fr: "Dessécher et pocher.", en: "Dry out and pipe." }, isPreview: false, durationSec: 710 },
    ],
  },
  {
    slug: { fr: "gateaux-de-fete", en: "celebration-cakes" },
    title: { fr: "Gâteaux de fête", en: "Celebration cakes" },
    summary: { fr: "Montage, glaçage et décor.", en: "Stacking, icing and decoration." },
    description: {
      fr: "Créez un gâteau étagé digne d'une vitrine.",
      en: "Build a layered cake worthy of a shop window.",
    },
    level: "intermediate",
    price: 6900,
    lessons: [
      { title: { fr: "Le biscuit génoise", en: "Genoise sponge" }, body: { fr: "Monter les œufs.", en: "Whip the eggs." }, isPreview: true, durationSec: 600 },
      { title: { fr: "La crème au beurre", en: "Buttercream" }, body: { fr: "Meringue suisse.", en: "Swiss meringue." }, isPreview: false, durationSec: 560 },
      { title: { fr: "Le montage", en: "Assembly" }, body: { fr: "Niveler et lisser.", en: "Level and smooth." }, isPreview: false, durationSec: 830 },
    ],
  },
]

export type ProductSeed = {
  slug: Localized
  title: Localized
  description: Localized
  tagline: Localized
  priceDisplay: Localized
  /** Cents. */
  priceFrom: number
  category: "cake" | "dessert"
  /** FR slug of the course that teaches the technique, if any. */
  techniqueCourseSlug: string | null
  sortOrder: number
  externalUrl: string
}

/** Mock catalogue for the W5 storefront prototype. Fictional prices and links. */
export const productsSeed: ProductSeed[] = [
  {
    slug: { fr: "gateau-anniversaire-signature", en: "signature-birthday-cake" },
    title: { fr: "Gâteau d'anniversaire signature", en: "Signature birthday cake" },
    description: { fr: "Trois étages de génoise, crème au beurre meringuée, message personnalisé.", en: "Three layers of sponge, meringue buttercream, personal message." },
    tagline: { fr: "Vanille · framboise · crème au beurre", en: "Vanilla · raspberry · buttercream" },
    priceDisplay: { fr: "À partir de 95 $", en: "From $95" },
    priceFrom: 9500,
    category: "cake",
    techniqueCourseSlug: "gateaux-de-fete",
    sortOrder: 1,
    externalUrl: "https://shop.example.com/signature-birthday-cake",
  },
  {
    slug: { fr: "gateau-fleuri", en: "buttercream-flower-cake" },
    title: { fr: "Gâteau fleuri", en: "Buttercream flower cake" },
    description: { fr: "Fleurs pochées à la main en crème au beurre, couleurs au choix.", en: "Hand-piped buttercream flowers in your colours." },
    tagline: { fr: "Chocolat · noisette · fleurs pochées", en: "Chocolate · hazelnut · piped flowers" },
    priceDisplay: { fr: "À partir de 140 $", en: "From $140" },
    priceFrom: 14000,
    category: "cake",
    techniqueCourseSlug: "gateaux-de-fete",
    sortOrder: 2,
    externalUrl: "https://shop.example.com/buttercream-flower-cake",
  },
  {
    slug: { fr: "piece-montee-etages", en: "tiered-celebration-cake" },
    title: { fr: "Gâteau à étages", en: "Tiered celebration cake" },
    description: { fr: "Pour mariages et grandes fêtes, de 40 à 120 parts.", en: "For weddings and big parties, 40 to 120 portions." },
    tagline: { fr: "Pistache · griotte · fini lisse", en: "Pistachio · sour cherry · smooth finish" },
    priceDisplay: { fr: "À partir de 320 $", en: "From $320" },
    priceFrom: 32000,
    category: "cake",
    techniqueCourseSlug: null,
    sortOrder: 3,
    externalUrl: "https://shop.example.com/tiered-celebration-cake",
  },
  {
    slug: { fr: "tranche-du-jour", en: "slice-of-the-day" },
    title: { fr: "Tranche du jour", en: "Slice of the day" },
    description: { fr: "Une part du gâteau de la semaine.", en: "A slice of this week's cake." },
    tagline: { fr: "Génoise · confiture maison · crème", en: "Sponge · house jam · cream" },
    priceDisplay: { fr: "9 $", en: "$9" },
    priceFrom: 900,
    category: "dessert",
    techniqueCourseSlug: "gateaux-de-fete",
    sortOrder: 10,
    externalUrl: "https://shop.example.com/slice-of-the-day",
  },
  {
    slug: { fr: "tartelette-framboise", en: "raspberry-tartlet" },
    title: { fr: "Tartelette framboise", en: "Raspberry tartlet" },
    description: { fr: "Pâte sucrée, crème pâtissière vanille, framboises fraîches.", en: "Sweet shortcrust, vanilla pastry cream, fresh raspberries." },
    tagline: { fr: "Croustillant · vanille · fruit", en: "Crisp · vanilla · fruit" },
    priceDisplay: { fr: "7 $", en: "$7" },
    priceFrom: 700,
    category: "dessert",
    techniqueCourseSlug: "bases-de-la-patisserie",
    sortOrder: 11,
    externalUrl: "https://shop.example.com/raspberry-tartlet",
  },
  {
    slug: { fr: "chou-vanille", en: "vanilla-cream-puff" },
    title: { fr: "Chou à la crème", en: "Cream puff" },
    description: { fr: "Pâte à choux, craquelin, crème légère à la vanille.", en: "Choux pastry, craquelin, light vanilla cream." },
    tagline: { fr: "Léger · craquant · vanille", en: "Light · crunchy · vanilla" },
    priceDisplay: { fr: "5 $", en: "$5" },
    priceFrom: 500,
    category: "dessert",
    techniqueCourseSlug: "bases-de-la-patisserie",
    sortOrder: 12,
    externalUrl: "https://shop.example.com/vanilla-cream-puff",
  },
  {
    slug: { fr: "macarons-boite-6", en: "macarons-box-of-6" },
    title: { fr: "Macarons (boîte de 6)", en: "Macarons (box of 6)" },
    description: { fr: "Pistache, framboise, chocolat, citron, vanille, caramel.", en: "Pistachio, raspberry, chocolate, lemon, vanilla, caramel." },
    tagline: { fr: "Six parfums de saison", en: "Six seasonal flavours" },
    priceDisplay: { fr: "14 $", en: "$14" },
    priceFrom: 1400,
    category: "dessert",
    techniqueCourseSlug: "macarons-francais",
    sortOrder: 13,
    externalUrl: "https://shop.example.com/macarons-box-of-6",
  },
  {
    slug: { fr: "coffret-biscuits", en: "cookie-box" },
    title: { fr: "Coffret de biscuits", en: "Cookie box" },
    description: { fr: "Douze biscuits artisanaux, faits à la main.", en: "Twelve handmade artisan cookies." },
    tagline: { fr: "Beurre noisette · chocolat noir", en: "Brown butter · dark chocolate" },
    priceDisplay: { fr: "À partir de 30 $", en: "From $30" },
    priceFrom: 3000,
    category: "dessert",
    techniqueCourseSlug: null,
    sortOrder: 14,
    externalUrl: "https://shop.example.com/cookie-box",
  },
]

export const homeSeed = {
  slug: { fr: "accueil", en: "home" },
  title: { fr: "Accueil", en: "Home" },
  hero: {
    heading: { fr: "Cuisinez entre amis", en: "Cook with friends" },
    subheading: { fr: "Ateliers de pâtisserie à Montréal et en ligne.", en: "Pastry workshops in Montréal and online." },
    ctaLabel: { fr: "Voir les cours", en: "See courses" },
    ctaHref: "/courses",
  },
  gallery: { heading: { fr: "Nos créations", en: "Our creations" } },
  testimonials: {
    heading: { fr: "Ils ont adoré", en: "They loved it" },
    items: [
      { quote: { fr: "Un atelier chaleureux et précis.", en: "A warm and precise workshop." }, author: "Camille D.", role: { fr: "Participante", en: "Participant" } },
      { quote: { fr: "Mes macarons sont enfin réussis !", en: "My macarons finally worked!" }, author: "Alex R.", role: { fr: "Participant", en: "Participant" } },
    ],
  },
  cta: {
    heading: { fr: "Prêt à mettre la main à la pâte ?", en: "Ready to get your hands floury?" },
    body: { fr: "Réservez votre place dès aujourd'hui.", en: "Book your seat today." },
    buttonLabel: { fr: "Réserver", en: "Book now" },
    buttonHref: "/courses",
  },
  richText: {
    fr: "Cook for Friends propose des cours pour tous les niveaux.",
    en: "Cook for Friends offers classes for every level.",
  },
}

/** D1 defaults (DISCOVERY §8): ≥72 h refund 100 %, 24–72 h credit 100 %, <24 h none. */
export const cancellationTiers = [
  { minHoursBefore: 72, outcome: "refund" as const, percent: 100 },
  { minHoursBefore: 24, outcome: "credit" as const, percent: 100 },
  { minHoursBefore: 0, outcome: "none" as const, percent: 0 },
]
