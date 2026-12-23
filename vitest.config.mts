import path from "node:path";
import { defineConfig } from "vitest/config";

const alias = { "@": path.resolve("src"), "server-only": path.resolve("tests/stubs/empty.ts") };
const TEST_DB = "postgresql://eduvance:eduvance@localhost:54329/eduvance_test";

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      {
        resolve: { alias },
        test: {
          name: "integration", include: ["tests/integration/**/*.test.ts"], globalSetup: ["tests/integration/global-setup.ts"], setupFiles: ["tests/integration/setup.ts"],
          fileParallelism: false, testTimeout: 20_000, hookTimeout: 30_000,
          // Always the separate test database, whatever .env says. No AI, payment or storage provider is ever called.
          env: { DATABASE_URL: TEST_DB, DIRECT_URL: TEST_DB, DEMO_MODE: "true", ANTHROPIC_API_KEY: "", STRIPE_SECRET_KEY: "", SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "", APP_URL: "http://localhost:3000", AUTH_SECRET: "test-only" },
        },
      },
    ],
  },
});
