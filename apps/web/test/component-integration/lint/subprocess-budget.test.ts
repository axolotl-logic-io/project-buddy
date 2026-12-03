import { lintFixtures } from "./lint-fixtures.ts";

const MESSAGE = "The subprocess kit sets the deadline";

lintFixtures({
  name: "subprocess deadlines come from the owning runner",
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
});
