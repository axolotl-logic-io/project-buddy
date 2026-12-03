import { describe, expect, test } from "vitest";
import { checkLintFixture } from "./lint-fixtures.ts";

const MESSAGE = "from test/support/scratch-directory.mts";

describe("test scratch directory", () => {
  test("test fixture directories and copied trees use scratch space", async ({
    signal,
  }) => {
    await expect(
      checkLintFixture(
        {
          rules: ["test-scratch-directory"],
          samples: {
            "test/component-integration/scratch.test.ts": [
              ["fs.promises[ `mkdtemp` ](prefix);", MESSAGE],
              ["fs[ `mkdirSync` ](path);", MESSAGE],
              [
                "const { [ `mkdtemp` ]: temp } = fs.promises; await temp(prefix);",
                MESSAGE,
              ],
              [
                "await fs.promises.cp(source, 'test/component-integration/generated', { recursive: true });",
                MESSAGE,
              ],
              [
                "const options = { recursive: true }; await fs.promises[`cp`](source, destination, options);",
                MESSAGE,
              ],
              [
                "const fixture = scratchDirectory('copy'); await copyScratchTree(source, join(fixture, 'app'));",
              ],
              ["copyFileSync(source, destination);"],
            ],
            "test/component-integration/copy.test.ts": [
              ["import { cpSync as copy } from 'node:fs';", MESSAGE],
            ],
          },
        },
        signal,
      ),
    ).resolves.toStrictEqual([]);
  });
});
