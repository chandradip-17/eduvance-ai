import { defineConfig } from "@playwright/test";

const port = process.env.E2E_PORT ?? "3100";

/** Runs against a production build and the separate test database. Uses the Edge browser that ships with Windows, or Chrome elsewhere. */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  retries: 0,
  fullyParallel: true,
  workers: 4,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${port}`, channel: process.env.E2E_CHANNEL ?? (process.platform === "win32" ? "msedge" : "chrome"), viewport: { width: 1280, height: 800 }, trace: "retain-on-failure" },
  webServer: {
    command: `node node_modules/next/dist/bin/next start -p ${port}`, url: `http://localhost:${port}/api/health`, reuseExistingServer: false, timeout: 60_000,
    env: { DATABASE_URL: "postgresql://eduvance:eduvance@localhost:54329/eduvance_test", DEMO_MODE: "true", ANTHROPIC_API_KEY: "", STRIPE_SECRET_KEY: "", APP_URL: `http://localhost:${port}` },
  },
});
