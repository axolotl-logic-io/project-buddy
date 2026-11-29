import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: [
      "test/component-integration/scripts/db/migration-upgrade.spec.ts",
    ],
    testTimeout: 60_000,
  },
});
