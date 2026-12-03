import { expect, test } from "vitest";
import { sessionCookie } from "@/auth/session-token.ts";
import { readSessionSecret } from "@/env.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { withDevelopmentServer } from "./dev-server-test-kit.ts";

const TEST_TIMEOUT_MS = 90_000;
const VALIDATION_END = /<VALIDATION_MESSAGE>.*"type":"validation_end"/u;
const URL_DATA_ERROR = "Next.js encountered URL data";

test("Next.js validates signed-in shells without a URL data error", {
  timeout: TEST_TIMEOUT_MS,
}, async ({ signal, task }) => {
  const account = await testUser();
  const data = testData(account);
  const quest = await data.quest("Open the den");
  await data.task(quest, "Feed the fox");
  const rite = await data.rite("Walk the woods");
  const session = await sessionCookie(account, readSessionSecret(), new Date());

  const { stdout, stderr } = await withDevelopmentServer(
    { hostname: "localhost", signal, budget: task, logValidation: true },
    async (origin, waitForLogLine): Promise<void> => {
      async function validate(path: string, content: string): Promise<void> {
        // Next validates after the response ends.
        const validated = waitForLogLine(
          (line) => VALIDATION_END.test(line) && line.includes(`${path}"`),
        );
        const response = await fetch(new URL(path, origin), {
          headers: { cookie: `${session.name}=${session.value}` },
          redirect: "manual",
          signal,
        });
        expect(response.ok, path).toBe(true);
        expect(await response.text(), path).toContain(content);
        await validated;
      }

      await validate(`/quests/${quest.id}`, quest.name);
      await validate("/quests", quest.name);
      await validate("/quests?q=fox", "<mark>fox</mark>");
      await validate(`/grimoire/${rite.id}`, rite.firstMessage);
      await validate("/activity-log", ACTIVITY_LOG_COPY.intro);
      const logQuery = new URLSearchParams({
        show: "health",
        before: "2000-01-01",
      });
      await validate(`/activity-log?${logQuery}`, ACTIVITY_LOG_COPY.latest);
      await validate("/grimoire", rite.name);
      const riteQuery = new URLSearchParams({ filter: "own", q: "woods" });
      await validate(`/grimoire?${riteQuery}`, rite.name);
    },
  );

  expect(stdout + stderr).not.toContain(URL_DATA_ERROR);
});
