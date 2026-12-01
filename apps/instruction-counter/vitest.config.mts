import { defineConfig } from "vitest/config";
import { TEST_TIMEOUT_MS } from "./test-timeout.ts";

export default defineConfig({ test: { testTimeout: TEST_TIMEOUT_MS } });
