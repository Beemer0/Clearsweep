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
  // Every spec runs on every project: laptop layout (card beside the drawing) and phone layout (card at
  // the bottom of the screen), in each engine docs/PRD.md §10 promises (Chrome/Edge, Safari/iOS Safari, Firefox).
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "iphone", use: { ...devices["iPhone 15"] } },
  ],
  webServer: {
    command: "npx tsx scripts/serve-export.ts",
    url: `${BASE_URL}/`,
    env: { E2E_PORT: String(PORT) },
    reuseExistingServer: false,
  },
});
