import { defineConfig, devices } from "@playwright/test";

// Run through `npm run e2e`, which isolates the environment. Specs share one
// local database, so each test seeds its own league.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 3,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "phone", use: { ...devices["iPhone 13"], browserName: "chromium" } },
    { name: "desktop", use: { viewport: { width: 1280, height: 860 } }, grep: /@desktop/ },
  ],
  webServer: {
    command: "node_modules/.bin/next start -p 3100",
    url: "http://localhost:3100/api/version",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
