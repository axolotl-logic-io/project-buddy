import { lintFixtures } from "./lint-fixtures.ts";

lintFixtures({
  name: "route loading lint accepts a subtree boundary and rejects one around the route",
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
});
