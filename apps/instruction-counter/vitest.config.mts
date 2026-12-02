import { defineConfig } from "vitest/config";
import { TEST_BUDGET } from "./test-timeout.ts";

export default defineConfig({ test: { testTimeout: TEST_BUDGET.timeout } });
