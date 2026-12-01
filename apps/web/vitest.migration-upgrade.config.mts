import { defineConfig } from "vitest/config";
import { MIGRATION_UPGRADE_TEST_TIMEOUT_MS } from "./test/support/test-timeouts.mts";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: [
      "test/component-integration/scripts/db/migration-upgrade.spec.ts",
    ],
    testTimeout: MIGRATION_UPGRADE_TEST_TIMEOUT_MS,
  },
});
