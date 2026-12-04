// @vitest-environment node
// An .mts file, as vitest.config.mts is: tsc reads it after the .ts files, so
// the browser matcher types vitest/node brings in don't replace the
// toHaveTextContent(RegExp) that test/component-integration/browser-matchers.d.ts gives the specs.
import { describe, expect, test } from "vitest";
import config from "../../vitest.config.mts";

// Each browser project's name and the browsers that run its tests.
function browserProjects(): { name: string; browsers: string[] }[] {
  return (config.test?.projects ?? []).flatMap((project) => {
    if (typeof project !== "object" || !("test" in project)) {
      return [];
    }
    const { name, browser } = project.test ?? {};
    if (browser?.enabled !== true) {
      return [];
    }
    return [
      {
        name: String(name),
        browsers: (browser.instances ?? []).map(({ browser: b }) => b),
      },
    ];
  });
}

describe("Vitest configuration", () => {
  // Firefox is the Kindle's only browser (#1466).
  test("every browser project runs its tests in Chromium, WebKit and Firefox", () => {
    const projects = browserProjects();

    expect(projects.map(({ name }) => name)).toStrictEqual([
      "browser",
      "browser-America/New_York",
      "browser-Asia/Tokyo",
      "browser-touch",
    ]);
    expect(projects).toStrictEqual(
      projects.map(({ name }) => ({
        name,
        browsers: ["chromium", "webkit", "firefox"],
      })),
    );
  });
});
