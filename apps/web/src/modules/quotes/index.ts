import type { CollectionConfig, GlobalConfig, TaskConfig } from "payload"
import { photos, requests, settings, photoPrefix } from "./collections/schema"
import { notifyTask } from "./server/notify"
export const quotesCollections: CollectionConfig[] = [photos, requests]
export const quotesGlobals: GlobalConfig[] = [settings]
export const quotesJobTasks: TaskConfig[] = [notifyTask]
export { photoPrefix }
export { handleCakeRequest } from "./server/submit"
export { seedCakeForm } from "./server/seed"
export { getCakeFormView } from "./server/view"
