import { defineConfig } from "vitest/config";
import { MIGRATION_UPGRADE_TEST_TIMEOUT_MS } from "./test/support/test-timeouts.mts";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["test/integration/scripts/db/migration-upgrade.test.ts"],
    testTimeout: MIGRATION_UPGRADE_TEST_TIMEOUT_MS,
  },
});
