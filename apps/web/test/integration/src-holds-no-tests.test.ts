import { describe, expect, test } from "vitest";

// Test suites live under test/. Storybook discovers fixtures under stories/.
const TEST_FILES = Object.keys(
  import.meta.glob([
    "/**/*.{test,spec,stories}.{ts,tsx,mts,sh}",
    "!/node_modules/**",
    "!/test/{unit,integration,storybook,system,system-integration,acceptance,lighthouse}/**",
    "!/stories/**/*.stories.tsx",
    "/src/**/__snapshots__/**",
  ]),
);
const TEST_HELPERS = Object.keys(
  import.meta.glob([
    "/src/**/fake-*.{ts,tsx}",
    "/src/**/*-fixtures.{ts,tsx}",
    "/src/**/*-test-kit.{ts,tsx}",
  ]),
);

describe("src/", () => {
  test("holds no test file", () => {
    expect(TEST_FILES).toStrictEqual([]);
  });

  test("holds no test helper", () => {
    expect(TEST_HELPERS).toStrictEqual([]);
  });
});
