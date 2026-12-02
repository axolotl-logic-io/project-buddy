import { expect, test } from "vitest";
import { checkLintFixture } from "./lint-fixtures.ts";

const MESSAGE = "Use checkLintFixture";

test("Grit fixture tests use the shared Biome runner", async ({
  signal,
  task,
}) => {
  await expect(
    checkLintFixture(
      {
        rules: ["grit-fixtures"],
        samples: {
          "test/component-integration/lint/samples.test.ts": [
            ['const binary = "../../node_modules/.bin/biome";', MESSAGE],
            ['const args = ["lint", "--only=plugin"];', MESSAGE],
            ['import { checkLintFixture } from "./lint-fixtures.ts";'],
          ],
          "test/component-integration/lint/lint-fixtures.ts": [
            ['const binary = "../../node_modules/.bin/biome";'],
            ['const args = ["lint", "--only=plugin"];'],
          ],
        },
      },
      { signal, task },
    ),
  ).resolves.toStrictEqual([]);
});
