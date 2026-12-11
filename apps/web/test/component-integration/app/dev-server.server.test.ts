import { describe, expect, test } from "vitest";
import { sessionCookie } from "@/auth/session-token.ts";
import { readSessionSecret } from "@/env.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { matching } from "../../support/matchers.mts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { withDevelopmentServer } from "./dev-server-test-kit.ts";

const TEST_TIMEOUT_MS = 90_000;
const VALIDATION_END = /<VALIDATION_MESSAGE>.*"type":"validation_end"/u;
const HIGHLIGHTED_FOX = /<mark(?: [^>]*)?>fox<\/mark>/u;
const URL_DATA_ERROR = "Next.js encountered URL data";
const RUNTIME_DATA_ERROR = "Next.js encountered runtime data";

interface PageResponse {
  readonly path: string;
  readonly ok: boolean;
  readonly html: string;
}

function pathWithQuery(
  pathname: string,
  query: Record<string, string>,
): string {
  const url = new URL(pathname, "http://localhost");
  for (const [name, value] of Object.entries(query)) {
    url.searchParams.set(name, value);
  }
  return `${url.pathname}${url.search}`;
}

describe("dev server instant validation", () => {
  test("renders signed-in pages without instant navigation errors", {
    timeout: TEST_TIMEOUT_MS,
  }, async ({ signal }) => {
    const account = await testUser();
    const data = testData(account);
    const quest = await data.quest("Open the den");
    await data.task(quest, "Feed the fox");
    const rite = await data.rite("Walk the woods");
    const pages = [
      { path: "/", content: HEALTH_COPY.heading },
      { path: `/quests/${quest.id}`, content: quest.name },
      { path: "/quests", content: quest.name },
      { path: "/quests?q=fox", content: HIGHLIGHTED_FOX },
      { path: "/badlands", content: FIGHTS_COPY.badlands },
      {
        path: pathWithQuery("/badlands", { quest: quest.id }),
        content: quest.name,
      },
      { path: `/grimoire/${rite.id}`, content: rite.firstMessage },
      { path: "/activity-log", content: ACTIVITY_LOG_COPY.intro },
      {
        path: pathWithQuery("/activity-log", {
          show: "health",
          before: "2000-01-01",
        }),
        content: ACTIVITY_LOG_COPY.latest,
      },
      { path: "/grimoire", content: rite.name },
      {
        path: pathWithQuery("/grimoire", { filter: "own", q: "woods" }),
        content: rite.name,
      },
    ];
    const session = await sessionCookie(
      account,
      readSessionSecret(),
      new Date(),
    );

    const { result, stdout, stderr } = await withDevelopmentServer(
      { hostname: "localhost", signal, logValidation: true },
      async (origin, waitForLogLine): Promise<readonly PageResponse[]> =>
        await pages.reduce(async (previous, { path }) => {
          const responses = await previous;
          // Next validates after the response ends. Observe one request at a time.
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
          return [...responses, { path, ok: response.ok, html }];
        }, Promise.resolve<readonly PageResponse[]>([])),
    );

    expect(result).toStrictEqual(
      pages.map(({ path, content }) => ({
        path,
        ok: true,
        html: matching.stringMatching(content),
      })),
    );
    expect(stdout + stderr).not.toContain(URL_DATA_ERROR);
    expect(stdout + stderr).not.toContain(RUNTIME_DATA_ERROR);
  });
});
