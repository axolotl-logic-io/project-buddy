import { describe, expect, test } from "vitest";
import { sessionCookie } from "@/auth/session-token.ts";
import { readSessionSecret } from "@/env.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { withDevelopmentServer } from "./dev-server-test-kit.ts";

const TEST_TIMEOUT_MS = 90_000;
const VALIDATION_END = /<VALIDATION_MESSAGE>.*"type":"validation_end"/u;
const URL_DATA_ERROR = "Next.js encountered URL data";

describe("dev server instant validation", () => {
  test("validates the quest shell without a URL data error", {
    timeout: TEST_TIMEOUT_MS,
  }, async ({ signal }) => {
    const account = await testUser();
    const quest = await testData(account).quest("Open the den");
    const path = `/quests/${quest.id}`;
    const session = await sessionCookie(
      account,
      readSessionSecret(),
      new Date(),
    );

    const { result, stdout, stderr } = await withDevelopmentServer(
      { hostname: "localhost", signal, logValidation: true },
      async (
        origin,
        waitForLogLine,
      ): Promise<{ ok: boolean; html: string }> => {
        // Next validates after the response ends.
        const validated = waitForLogLine(
          (line) => VALIDATION_END.test(line) && line.includes(`${path}"`),
        );
        const response = await fetch(new URL(path, origin), {
          headers: { cookie: `${session.name}=${session.value}` },
          redirect: "manual",
          signal,
        });

        const html = await response.text();
        if (response.ok) {
          await validated;
        }
        return { ok: response.ok, html };
      },
    );

    expect(result.ok).toBe(true);
    expect(result.html).toContain(quest.name);
    expect(stdout + stderr).not.toContain(URL_DATA_ERROR);
  });
});
