import { defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"
import path from "path"

// Integration files share one Postgres DB and run in parallel. These files write
// globals (cancellation-policy, site-settings) that other files read, so they run
// in a later group, one file at a time, after all other files finish (W4-19).
// include/exclude live only on the projects: `extends: true` concatenates arrays.
const ALL_TESTS = ["src/**/*.test.ts", "src/**/*.test.tsx", "test/**/*.test.ts"]
const BASE_EXCLUDE = ["e2e/**", "node_modules/**"]
const GLOBAL_WRITERS = [
  "src/modules/commerce/__tests__/dessert-payments.test.ts",
  "src/modules/desserts/__tests__/order-emails.test.ts",
  "src/modules/desserts/__tests__/integration.test.ts",
  "src/modules/quotes/__tests__/integration.test.ts",
  "src/modules/scheduling/__tests__/cancel.test.ts",
  "src/modules/catalog/__tests__/read-api.test.ts",
  "src/modules/catalog/__tests__/schema.test.ts",
  "src/modules/commerce/__tests__/multi-seat-schema.test.ts",
]

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node",
    globals: true,
    setupFiles: ["./test/setup.ts"],
    projects: [
      {
        extends: true,
        test: { name: "parallel", include: ALL_TESTS, exclude: [...BASE_EXCLUDE, ...GLOBAL_WRITERS], sequence: { groupOrder: 0 } },
      },
      {
        extends: true,
        test: {
          name: "global-writers",
          include: GLOBAL_WRITERS,
          exclude: BASE_EXCLUDE,
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
    // next-intl imports "next/navigation" extensionless; bundle it so vite resolves it.
    server: { deps: { inline: [/next-intl/] } },
    coverage: {
      provider: "v8",
      include: ["src/modules/**"],
      exclude: ["src/modules/**/*.test.ts", "src/modules/**/index.ts"],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@payload-config": path.resolve(__dirname, "./src/payload.config.ts"),
    },
  },
})
