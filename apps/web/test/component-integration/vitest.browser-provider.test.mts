// @vitest-environment node
// An .mts file, as vitest.config.mts is: tsc reads it after the .ts files, so
// the browser matcher types vitest/node brings in don't replace the
// toHaveTextContent(RegExp) that test/component-integration/browser-matchers.d.ts gives the specs.
import { describe, expect, test } from "vitest";
import { WEBKIT_CPU_RENDERING } from "../../scripts/test-env/webkit-cpu-rendering.mts";
import { playwrightProvider } from "../../vitest.browser-provider.mts";

describe("Vitest browser provider", () => {
  // With no GPU, WebKit's frames wait on painting through software OpenGL,
  // and the first click after a render can wait seconds for them (#1263).
  test("the browser projects' browsers paint on the CPU and keep this process's environment", () => {
    const { launchOptions } = playwrightProvider().options;

    expect(launchOptions?.env).toMatchObject(WEBKIT_CPU_RENDERING);
    expect(launchOptions?.env).toHaveProperty("PATH");
  });

  test("a browser project's own options are kept beside CPU painting", () => {
    const { launchOptions, contextOptions } = playwrightProvider({
      launchOptions: { slowMo: 1 },
      contextOptions: { hasTouch: true },
    }).options;

    expect(launchOptions?.slowMo).toBe(1);
    expect(launchOptions?.env).toMatchObject(WEBKIT_CPU_RENDERING);
    expect(contextOptions).toStrictEqual({ hasTouch: true });
  });
});
