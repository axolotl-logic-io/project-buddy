import { afterEach, describe, expect, test, vi } from "vitest";
import { withAppErrors } from "@/errors/to-app-error.ts";

describe("database reads during a release", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test.each([
    { state: "closed:dpl_current", errorCase: "updating" },
    { state: "verify:dpl_current", errorCase: "updating" },
    { state: "open:dpl_previous", errorCase: "updating" },
    { state: "open:dpl_current", errorCase: "database-query-failed" },
  ])(
    "a schema error in $state reaches the page as $errorCase",
    async ({ state, errorCase }) => {
      vi.stubEnv("VERCEL_ENV", "production");
      vi.stubEnv("VERCEL_DEPLOYMENT_ID", "dpl_current");
      vi.stubEnv(
        "RELEASE_CONFIG_URL",
        "https://edge-config.vercel.com/ecfg_test?token=example",
      );
      vi.stubGlobal(
        "fetch",
        (): Promise<Response> => Promise.resolve(Response.json(state)),
      );
      vi.spyOn(console, "error").mockImplementation(() => undefined);

      const missingColumn = Object.assign(new Error("Column does not exist"), {
        name: "error",
        code: "42703",
      });

      await expect(
        withAppErrors("read lists", () => Promise.reject(missingColumn)),
      ).rejects.toMatchObject({ digest: errorCase });
    },
  );
});
