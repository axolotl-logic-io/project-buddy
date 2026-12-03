import { describe, expect, test } from "vitest";
import { checkLintFixture } from "./lint-fixtures.ts";

const MESSAGE = "Create mutable fakes inside a test or its per-test helper";

describe("test fixture scope", () => {
  test("mutable fixtures are created per test", async ({ signal }) => {
    await expect(
      checkLintFixture(
        {
          rules: ["test-fixture-scope"],
          samples: {
            "test/component-integration/scope.test.ts": [
              ["const shared = renderTimer(schedule);", MESSAGE],
              [
                "describe('timer', () => { const rendered = renderTimer(schedule); });",
                MESSAGE,
              ],
              ["beforeAll(() => vi.useFakeTimers());", MESSAGE],
              [
                "function setupSuite() { vi.useFakeTimers(); } beforeAll(setupSuite);",
                MESSAGE,
              ],
              [
                "const renderSuite = () => renderTimer(schedule); describe('shared', renderSuite);",
                MESSAGE,
              ],
              ["const eagerCall = (() => renderSetup()).call(null);", MESSAGE],
              [
                "function makeShared() { return renderTimer(schedule); } const runningTimer = makeShared();",
                MESSAGE,
              ],
              [
                "function makeTimers() { vi.useFakeTimers(); } beforeAll(() => makeTimers());",
                MESSAGE,
              ],
              [
                "suite.each(schedules)('timer', function (schedule) { renderTimer(schedule); });",
                MESSAGE,
              ],
              ["const eager = (() => renderTimer(schedule))();", MESSAGE],
              [
                "const eagerAsync = (async function () { return renderSetup(); })();",
                MESSAGE,
              ],
              [
                "function renderForTest() { return renderTimer(schedule); } test('runs the timer', () => renderForTest());",
              ],
              [
                "describe('timer', () => { beforeEach(() => vi.useFakeTimers()); test('starts', () => renderTimer(schedule)); });",
              ],
              [
                "test('starts immediately', () => (() => renderTimer(schedule))());",
              ],
            ],
          },
        },
        signal,
      ),
    ).resolves.toStrictEqual([]);
  });
});
