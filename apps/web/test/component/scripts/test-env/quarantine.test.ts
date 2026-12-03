// PB_QUARANTINE chooses whether a run runs, skips or runs only the
// quarantined tests, and CI's choice follows the pull request's base branch
// (scripts/test-env/quarantine.mts).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  laneOf,
  PLAYWRIGHT_QUARANTINE_TAG,
  playwrightFilter,
  QUARANTINE_TAG,
  quarantineChoice,
  vitestTagsFilter,
} from "../../../../scripts/test-env/quarantine.mts";

const WEBKIT = /@webkit/u;

// The titles, each followed by its tags as Playwright matches them, that a
// project with the filter runs.
function selected(filter: { grep?: RegExp; grepInvert?: RegExp }): string[] {
  const titles = [
    "plain",
    `flaky ${PLAYWRIGHT_QUARANTINE_TAG}`,
    "router @webkit",
    `flaky router @webkit ${PLAYWRIGHT_QUARANTINE_TAG}`,
  ];
  return titles.filter(
    (title) =>
      !(filter.grepInvert?.test(title) ?? false) &&
      (filter.grep?.test(title) ?? true),
  );
}

describe("quarantine", () => {
  beforeEach(() => {
    for (const name of [
      "PB_QUARANTINE",
      "GITHUB_EVENT_NAME",
      "GITHUB_BASE_REF",
      "GITHUB_REF_NAME",
    ]) {
      vi.stubEnv(name, "");
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("the quarantine mode", () => {
    test("runs every test when PB_QUARANTINE is unset", () => {
      expect(quarantineChoice()).toStrictEqual({
        mode: "run",
        reason: "PB_QUARANTINE is unset",
      });
    });

    test.each(["run", "skip", "only"])("takes PB_QUARANTINE=%s", (mode) => {
      vi.stubEnv("PB_QUARANTINE", mode);

      expect(quarantineChoice().mode).toBe(mode);
    });

    test.each([
      {
        event: "pull_request",
        base: "integration",
        ref: "",
        mode: "skip",
        reason: "a pull request into integration",
      },
      {
        event: "push",
        base: "",
        ref: "integration",
        mode: "run",
        reason: "a push event on integration",
      },
      {
        event: "pull_request",
        base: "main",
        ref: "",
        mode: "run",
        reason: "a pull request into main",
      },
      {
        event: "push",
        base: "",
        ref: "main",
        mode: "run",
        reason: "a push event on main",
      },
      {
        event: "",
        base: "",
        ref: "",
        mode: "run",
        reason: "no GitHub Actions event",
      },
    ])(
      "on CI, selects $mode for $reason",
      ({ event, base, ref, mode, reason }) => {
        vi.stubEnv("PB_QUARANTINE", "ci");
        vi.stubEnv("GITHUB_EVENT_NAME", event);
        vi.stubEnv("GITHUB_BASE_REF", base);
        vi.stubEnv("GITHUB_REF_NAME", ref);

        expect(quarantineChoice()).toStrictEqual({
          mode,
          reason: `PB_QUARANTINE=ci, for ${reason}`,
        });
      },
    );

    test("refuses a mode it doesn't know, so a typo never skips tests", () => {
      vi.stubEnv("PB_QUARANTINE", "skipped");

      expect(() => quarantineChoice()).toThrow(
        'PB_QUARANTINE must be run, skip, only or ci, not "skipped"',
      );
    });
  });

  describe("the runners' filters", () => {
    test.each([
      ["run", {}],
      ["skip", { tagsFilter: [`!${QUARANTINE_TAG}`] }],
      ["only", { tagsFilter: [QUARANTINE_TAG] }],
    ])("selects Vitest tags for %s", (mode, filter) => {
      vi.stubEnv("PB_QUARANTINE", mode);

      expect(vitestTagsFilter()).toStrictEqual(filter);
    });

    test.each([
      ["run", ["plain", "flaky", "router", "flaky router"]],
      ["skip", ["plain", "router"]],
      ["only", ["flaky", "flaky router"]],
    ])("configures Playwright's Chromium project for %s", (mode, titles) => {
      vi.stubEnv("PB_QUARANTINE", mode);

      expect(
        selected(playwrightFilter()).map((title) => title.split(" @")[0]),
      ).toStrictEqual(titles);
    });

    test.each([
      ["run", ["router", "flaky router"]],
      ["skip", ["router"]],
      ["only", ["flaky router"]],
    ])(
      "configures Playwright's WebKit project, which runs @webkit tests, for %s",
      (mode, titles) => {
        vi.stubEnv("PB_QUARANTINE", mode);

        expect(
          selected(playwrightFilter(WEBKIT)).map(
            (title) => title.split(" @")[0],
          ),
        ).toStrictEqual(titles);
      },
    );
  });

  test.each([
    ["test/component-integration/x.server.test.ts", "server"],
    ["test/component-integration/x.browser.test.tsx", "browser"],
    ["test/component-integration/x.zoned.browser.test.tsx", "browser"],
    ["test/system/x.spec.ts", "system"],
    ["test/acceptance/x.spec.ts", "system"],
    ["test/component/x.test.ts", "repository"],
    ["test/component-integration/vitest.browser-deps.test.mts", "repository"],
  ])("%s runs in test:%s", (file, lane) => {
    expect(laneOf(file)).toBe(lane);
  });
});
