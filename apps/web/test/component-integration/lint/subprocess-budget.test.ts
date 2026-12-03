import { describe, expect, test } from "vitest";
import { checkLintFixture } from "./lint-fixtures.ts";

const MESSAGE = "The subprocess kit sets the deadline";

describe("subprocess budget", () => {
  test("subprocess deadlines come from the owning runner", async ({
    signal,
  }) => {
    await expect(
      checkLintFixture(
        {
          rules: ["subprocess-budget"],
          samples: {
            "test/component-integration/budget.test.ts": [
              [
                "test('short budget', ({ task }) => { const short = { ...task, timeout: task.timeout - 2_000 }; subprocesses(short); });",
                MESSAGE,
              ],
              [
                "const renamed = { name: 'runner budget', timeout: 1 }; subprocesses(renamed);",
                MESSAGE,
              ],
              [
                "test('deadline option', () => subprocesses().run('node', [], { timeout: 1 }));",
                MESSAGE,
              ],
              ["test('full budget', () => subprocesses().run('node', []));"],
            ],
          },
        },
        signal,
      ),
    ).resolves.toStrictEqual([]);
  });
});
