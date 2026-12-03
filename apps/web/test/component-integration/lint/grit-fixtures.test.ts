import { describe, expect, test } from "vitest";
import { checkLintFixture } from "./lint-fixtures.ts";

const MESSAGE = "Use checkLintFixture";

describe("grit fixtures", () => {
  test("uses the shared Biome runner for Grit fixtures", async ({ signal }) => {
    await expect(
      checkLintFixture(
        {
          rules: ["grit-fixtures"],
          samples: {
            "test/component-integration/lint/samples.test.ts": [
              ['const binary = "../../node_modules/.bin/biome";', MESSAGE],
              ['const args = ["lint", "--only=plugin"];', MESSAGE],
              [
                `await subprocesses().run("biome", ["lint", "--only", "plugin"]);`,
                MESSAGE,
              ],
              [
                `await subprocesses().run(join("node_modules", ".bin", "biome"), ["lint"]);`,
                MESSAGE,
              ],
              [
                `const binary = path.resolve(root, "node_modules/.bin", "biome"); await subprocesses().run(binary, ["lint"]);`,
                MESSAGE,
              ],
              [
                `await subprocesses().run("biome", ["lint", "--only", "suspicious"]);`,
              ],
              [
                `const only = "--only"; const category = "plugin"; const options = ["lint", only, category]; await subprocesses().run("biome", options);`,
                MESSAGE,
              ],
              [
                `const bin = ".bin"; const tool = "biome"; await subprocesses().run(join(root, bin, tool), ["lint"]);`,
                MESSAGE,
              ],
              [
                `const executableDir = join(root, "node_modules", ".bin"); await subprocesses().run(join(executableDir, "biome"), ["lint"]);`,
                MESSAGE,
              ],
              ['import { checkLintFixture } from "./lint-fixtures.ts";'],
            ],
            "test/component-integration/lint/lint-fixtures.ts": [
              ['const binary = "../../node_modules/.bin/biome";'],
              ['const args = ["lint", "--only=plugin"];'],
            ],
          },
        },
        { signal },
      ),
    ).resolves.toStrictEqual([]);
  });
});
