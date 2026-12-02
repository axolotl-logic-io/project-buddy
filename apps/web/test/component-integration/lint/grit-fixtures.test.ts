import { lintFixtures } from "./lint-fixtures.ts";

const MESSAGE = "Use lintFixtures";

lintFixtures({
  name: "Grit fixture tests use the shared Biome runner",
  rules: ["grit-fixtures"],
  samples: {
    "test/component-integration/lint/samples.test.ts": [
      ['const binary = "../../node_modules/.bin/biome";', MESSAGE],
      ['const args = ["lint", "--only=plugin"];', MESSAGE],
      ['import { lintFixtures } from "./lint-fixtures.ts";'],
    ],
    "test/component-integration/lint/lint-fixtures.ts": [
      ['const binary = "../../node_modules/.bin/biome";'],
      ['const args = ["lint", "--only=plugin"];'],
    ],
  },
});
