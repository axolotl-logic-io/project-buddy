import { describe, expect, test } from "vitest";
import { checkLintFixture } from "./lint-fixtures.ts";

describe("route loading", () => {
  test("route loading lint accepts a subtree boundary and rejects one around the route", async ({
    signal,
    task,
  }) => {
    await expect(
      checkLintFixture(
        {
          rules: ["route-loading"],
          samples: {
            "src/app/route/page.tsx": [
              [
                "export default function Page() { return <Suspense><Content /></Suspense>; }",
                "Use loading.tsx for route-level loading.",
              ],
            ],
            "src/app/subtree/page.tsx": [
              [
                "export default function Page() { return <main><Suspense><Content /></Suspense></main>; }",
              ],
            ],
          },
        },
        { signal, task },
      ),
    ).resolves.toStrictEqual([]);
  });
});
