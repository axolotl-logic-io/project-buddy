import { copyFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { scratchDirectory } from "../../support/scratch-directory.mts";
import { subprocesses } from "../../support/subprocess-test-kit.mts";

const BIOME = fileURLToPath(
  new URL("../../../../../node_modules/.bin/biome", import.meta.url),
);
const RULE = fileURLToPath(
  new URL("../../../lint/route-loading.grit", import.meta.url),
);
const DIAGNOSTIC = "Use loading.tsx for route-level loading.";

test("route loading lint accepts a subtree boundary and rejects one around the route", async ({
  signal,
  task,
}) => {
  const fixture = scratchDirectory("route-loading");
  try {
    await Promise.all([
      copyFile(RULE, join(fixture, "route-loading.grit")),
      writeFile(
        join(fixture, "biome.json"),
        JSON.stringify({ plugins: ["./route-loading.grit"] }),
      ),
      writeFile(
        join(fixture, "route.tsx"),
        "export default function Page() { return <Suspense><Content /></Suspense>; }",
      ),
      writeFile(
        join(fixture, "subtree.tsx"),
        "export default function Page() { return <main><Suspense><Content /></Suspense></main>; }",
      ),
    ]);
    const lint = subprocesses(task.timeout);
    const route = await lint.run(
      BIOME,
      ["lint", "--only=plugin", "route.tsx"],
      {
        allowFailure: true,
        cwd: fixture,
        signal,
      },
    );
    expect(route.status).toBe(1);
    expect(route.stderr).toContain(DIAGNOSTIC);
    const subtree = await lint.run(
      BIOME,
      ["lint", "--only=plugin", "subtree.tsx"],
      { cwd: fixture, signal },
    );
    expect(subtree.stderr).not.toContain(DIAGNOSTIC);
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});
