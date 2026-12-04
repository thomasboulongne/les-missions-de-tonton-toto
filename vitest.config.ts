import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // e2e/*.spec.ts are Playwright tests, run with `npm run test:e2e`.
    include: ["netlify/**/*.test.ts", "src/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
