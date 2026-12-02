import { expect, test } from "vitest";
import { requireTestCondition } from "../../support/test-condition.ts";

test("a failed test prerequisite reports what was missing", () => {
  expect(() => {
    requireTestCondition(false, "Missing row");
  }).toThrow("Missing row");
});

test("a satisfied test prerequisite lets the test continue", () => {
  expect(() => {
    requireTestCondition(true, "Missing row");
  }).not.toThrow();
});
