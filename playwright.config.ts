import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against the static export (npm run build first), served locally by
 * scripts/serve-export.ts. Dev-only: nothing here ships. The port is uncommon and an existing
 * server is never reused, so a stray local server is never tested by mistake.
 */
const PORT = 4317;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const isCI = process.env.CI !== undefined;

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: isCI,
  // No retries: a flaky offline or service-worker test should fail, not pass on a second try.
  retries: 0,
  reporter: isCI ? "github" : "list",
  use: { baseURL: BASE_URL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // Every spec runs on both: laptop layout (split pane) and phone layout (stacked, filters collapsed).
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npx tsx scripts/serve-export.ts",
    url: `${BASE_URL}/`,
    env: { E2E_PORT: String(PORT) },
    reuseExistingServer: false,
  },
});
