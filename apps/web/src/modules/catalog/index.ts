import type { CollectionConfig, GlobalConfig } from "payload"

import { Courses } from "./collections/courses"
import { Lessons } from "./collections/lessons"
import { Materials } from "./collections/materials"
import { Media } from "./collections/media"
import { Pages } from "./collections/pages"
import { Products } from "./collections/products"
import { Sessions } from "./collections/sessions"
import { CancellationPolicy } from "./globals/cancellation-policy"
import { SiteSettings } from "./globals/site-settings"

export const catalogCollections: CollectionConfig[] = [
  Courses,
  Sessions,
  Lessons,
  Materials,
  Products,
  Pages,
  Media,
]

export const catalogGlobals: GlobalConfig[] = [SiteSettings, CancellationPolicy]

export {
  getCourseCommerceRecord,
  getPublishedCourse,
  listCoursesByIds,
  listPublishedCourses,
} from "./server/courses"
export { getCourseLessonsContent, getLessonVideoRef, recordLessonVideo } from "./server/lessons"
export { getMaterialDownload } from "./server/materials"
export { getSessionView, listSessionsStartingBetween } from "./server/sessions"
export { getCancellationPolicy, getSiteSettings } from "./server/settings"
export { recordCourseStripeSync } from "./server/stripe-sync-record"
export type {
  CancellationPolicy,
  CancellationTier,
  CourseCard,
  CourseCommerceRecord,
  CourseStripeSyncPatch,
  CourseView,
  LessonContent,
  LessonOutline,
  LessonVideoPatch,
  LessonVideoRef,
  MaterialDownload,
  RichTextDoc,
  SessionLocation,
  SessionStatus,
  SessionSummary,
  SessionView,
  SiteSettings,
} from "./types"
export { getPrivacyPageHref, PRIVACY_SLUGS } from "./server/privacy-page"
