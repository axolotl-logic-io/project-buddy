import {
  devices,
  type PlaywrightTestOptions,
  type PlaywrightWorkerOptions,
  type Project,
} from "@playwright/test";
import { describe, expect, test, vi } from "vitest";
import config from "../../playwright.config.ts";
import { WEBKIT_CPU_RENDERING } from "../../scripts/test-env/webkit-cpu-rendering.mts";
import { matching } from "../support/matchers.mts";

function project(
  name: string,
): Project<PlaywrightTestOptions, PlaywrightWorkerOptions> | undefined {
  return config.projects?.find((candidate) => candidate.name === name);
}

const ALL_CASES = /.*/u;
const TIMING_REPORT = /^playwright-runs\/[^/]+\/timings\.json$/u;

describe("Playwright configuration", () => {
  // With no GPU, Linux WebKit's frames wait on painting through software
  // OpenGL, and a click after a render can wait seconds for them (#1275).
  test("the system tests' WebKit paints on the CPU and keeps this process's environment", () => {
    const webkit = project("webkit");

    expect(webkit?.use).toMatchObject(devices["Desktop Safari"]);
    expect(webkit?.use?.launchOptions?.env).toMatchObject(WEBKIT_CPU_RENDERING);
    expect(webkit?.use?.launchOptions?.env).toHaveProperty("PATH");
  });

  test("the system tests' Chromium launches as it did", () => {
    expect(project("chromium")?.use).toStrictEqual(devices["Desktop Chrome"]);
  });

  // Firefox is the Kindle's only browser, so it runs the whole suite (#1466).
  // Every Firefox test opens the site, so a Firefox that refused the run's
  // certificate would fail them all.
  test("the system tests run in Desktop Firefox", () => {
    expect(project("firefox")?.use).toMatchObject(devices["Desktop Firefox"]);
  });

  test("the Firefox project runs the same tests as Chromium, and WebKit a tagged subset", () => {
    const chromium = project("chromium");
    const firefox = project("firefox");

    expect(firefox?.grep).toStrictEqual(chromium?.grep);
    expect(firefox?.grepInvert).toStrictEqual(chromium?.grepInvert);
    expect(project("webkit")?.grep).not.toStrictEqual(chromium?.grep);
  });

  test("each CI system run writes a per-test JSON report beside its diagnostics", async () => {
    vi.stubEnv("CI", "true");
    vi.resetModules();
    try {
      const { default: ci } = await import("../../playwright.config.ts");

      expect(ci.reporter).toContainEqual([
        "json",
        { outputFile: matching.stringMatching(TIMING_REPORT) },
      ]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test.each([
    {
      suite: "system-integration",
      files: ["system-integration/**/*.spec.ts"],
      serverCount: 1,
    },
    { suite: "system", files: ["system/**/*.spec.ts"], serverCount: 2 },
    { suite: "acceptance", files: ["acceptance/**/*.spec.ts"], serverCount: 2 },
    {
      suite: "built-site",
      files: ["system/**/*.spec.ts", "acceptance/**/*.spec.ts"],
      serverCount: 2,
    },
    {
      suite: "playwright-helpers",
      files: ["component-integration/stable/*.spec.ts"],
      serverCount: 0,
    },
  ])(
    "$suite selects its own specs and starts the site when needed",
    async ({ suite, files, serverCount }) => {
      vi.stubEnv("PB_PLAYWRIGHT_SUITE", suite);
      vi.resetModules();
      try {
        const { default: selected } = await import(
          "../../playwright.config.ts"
        );

        expect(selected.testMatch).toStrictEqual(files);
        expect(selected.webServer).toHaveLength(serverCount);
      } finally {
        vi.unstubAllEnvs();
      }
    },
  );

  test("runs the Playwright helpers in WebKit without tags", async () => {
    vi.stubEnv("PB_PLAYWRIGHT_SUITE", "playwright-helpers");
    vi.resetModules();
    try {
      const { default: selected } = await import("../../playwright.config.ts");

      expect(
        selected.projects?.find(({ name }) => name === "webkit")?.grep,
      ).toStrictEqual(ALL_CASES);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
