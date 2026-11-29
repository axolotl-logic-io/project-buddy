import {
  devices,
  type PlaywrightTestOptions,
  type PlaywrightWorkerOptions,
  type Project,
} from "@playwright/test";
import { expect, test } from "vitest";
import config from "../../playwright.config.ts";
import { WEBKIT_CPU_RENDERING } from "../../scripts/test-env/webkit-cpu-rendering.mts";

function project(
  name: string,
): Project<PlaywrightTestOptions, PlaywrightWorkerOptions> | undefined {
  return config.projects?.find((candidate) => candidate.name === name);
}

// With no GPU, Linux WebKit's frames wait on painting through software
// OpenGL, and a click after a render can wait seconds for them (#1275).
test("the system tests' WebKit paints on the CPU and keeps this process's environment", () => {
  const webkit = project("webkit");
  expect(webkit?.use).toMatchObject(devices["Desktop Safari"]);
  expect(webkit?.use?.launchOptions?.env).toMatchObject(WEBKIT_CPU_RENDERING);
  expect(webkit?.use?.launchOptions?.env).toHaveProperty("PATH");
});

test("the system tests' Chromium launches as it did", () => {
  expect(project("chromium")?.use).toEqual(devices["Desktop Chrome"]);
});
