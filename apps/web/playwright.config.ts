import { defineConfig, devices } from "@playwright/test"

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000"

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["html", { open: "never" }], ["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Local override for machines Playwright no longer ships Chromium for (e.g. PW_CHANNEL=chrome)
        ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
      },
    },
  ],
  // CI already runs the shop server with Stripe and storage preloads.
  webServer:
    process.env.CI
      ? {
          command: "pnpm exec next start -p 3101",
          url: "http://localhost:3101/fr",
          env: { SHOP_ENABLED: "", NODE_OPTIONS: "" },
          timeout: 90_000,
        }
      : {
          command: "pnpm dev",
          env: { SHOP_ENABLED: "1" },
          url: baseURL,
          reuseExistingServer: true,
          timeout: 60_000,
        },
})
