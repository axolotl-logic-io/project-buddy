import { describe, expect, test } from "vitest";
import { matching } from "../../../web/test/support/matchers.mts";
import { runCounter } from "./cli-test-kit.ts";

const REPLY = JSON.stringify({
  instructions: [],
  descriptiveStatements: [],
  contentLines: [1],
});

describe("proxy authentication", () => {
  test("explicitly loads the installed proxy provider while disabling other extensions", async (): Promise<void> => {
    const result = await runCounter("Some context.", REPLY, {
      proxyInstalled: true,
    });

    expect(result.status).toBe(0);
    expect(result.invocation).toStrictEqual(
      matching.objectContaining({
        args: matching.arrayContaining([
          "--no-extensions",
          "--extension",
          matching.stringContaining(
            "/agent/npm/node_modules/pi-cliproxyapi/index.ts",
          ),
          "--no-tools",
          "--no-mcp",
          "--no-context-files",
        ]),
      }),
    );
  });

  test("uses ordinary pi credentials when the proxy extension is not installed", async (): Promise<void> => {
    const result = await runCounter("Some context.", REPLY);

    expect(result.status).toBe(0);
    expect(result.invocation).toStrictEqual(
      matching.objectContaining({
        args: matching.not.arrayContaining(["--extension"]),
      }),
    );
  });
});
