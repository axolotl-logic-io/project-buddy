import {
  type BrowserContext,
  expect,
  type Page,
  type Request,
} from "@playwright/test";
import type lighthouse from "lighthouse";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { observePageChange } from "../support/parts/page-change/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import {
  click,
  open as openPage,
  press,
  whenHydrated,
} from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import { withLighthouseBrowser } from "./browser.ts";
import { loadWindow, recordNetwork } from "./observations.ts";
import { CATEGORY, PAGE, PROFILE, SIGNED_OUT_PAGE } from "./options.ts";
import { checkContent, lighthousePages, seedPages } from "./pages.ts";
import { type Case, keepReport, reportSample, type Sample } from "./results.ts";
import { lighthouseRun } from "./run-options.ts";

const PAGE_CHANGE_TIMEOUT_MS = 10_000;
type Flags = NonNullable<Parameters<typeof lighthouse>[1]>;

const run = lighthouseRun();
const pages = PAGE.options.filter(
  (name) =>
    (run.page === undefined || name === run.page) &&
    (run.category !== "seo" || SIGNED_OUT_PAGE.safeParse(name).success),
);

async function goto(page: Page, url: string): Promise<void> {
  const response = await openPage(page, url);
  if (
    response?.ok() !== true ||
    page.url() !== url ||
    response.request().redirectedFrom() !== null
  ) {
    throw new Error(
      `address check: expected ${url}, browser ended at ${page.url()} (status ${response?.status() ?? "unknown"})`,
    );
  }
}

async function measure(
  browser: Parameters<Parameters<typeof withLighthouseBrowser>[3]>[0],
  sample: Sample,
  origin: string,
  seed: Awaited<ReturnType<typeof seedPages>>,
): Promise<void> {
  const { page, lighthousePage, network, problems } = browser;
  const target = lighthousePages(seed)[sample.page];
  const url = new URL(target.path, origin).href;
  const { defaultConfig, desktopConfig, navigation, snapshot, startTimespan } =
    await import("lighthouse");
  let config = desktopConfig;
  if (sample.profile === "phone") {
    config = defaultConfig;
  }
  let onlyCategories: string[] = [run.category];
  if (run.category === "all") {
    onlyCategories = CATEGORY.options.filter(
      (category) =>
        category !== "seo" || SIGNED_OUT_PAGE.safeParse(sample.page).success,
    );
  }
  const flags: Flags = {
    onlyCategories,
    skipAudits: ["bf-cache"],
    output: "json",
    disableStorageReset: true,
    disableFullPageScreenshot: true,
    screenEmulation: { disabled: true },
    emulatedUserAgent: false,
    // Navigation uses Lighthouse's standard simulation. The real browser's
    // transfers and input timings are measured separately.
    throttlingMethod: "simulate",
  };
  const traffic = await recordNetwork(network);

  async function runCase(
    name: Case["name"],
    address: string,
    action: (result: Case) => Promise<void>,
  ): Promise<void> {
    const result: Case = { name, numbers: {}, failures: [] };
    sample.cases.push(result);
    traffic.clear();
    const priorProblems = problems.length;
    const redirects: string[] = [];
    function documentRequest(request: Request): void {
      const from = request.redirectedFrom();
      if (request.isNavigationRequest() && from !== null) {
        redirects.push(`${from.url()} → ${request.url()}`);
      }
    }
    page.on("request", documentRequest);
    try {
      await action(result);
      if (page.url() !== address) {
        throw new Error(
          `address check: expected ${address}, browser ended at ${page.url()}`,
        );
      }
      await checkContent(page, sample.page, target, seed);
    } catch (problem) {
      result.failures.push(String(problem));
    } finally {
      page.off("request", documentRequest);
      result.failures.push(
        ...redirects.map((redirect) => `redirect check: ${redirect}`),
      );
      result.failures.push(...problems.slice(priorProblems));
    }
  }

  await runCase("cold", url, async (result) => {
    // Commit the blank document to end sign-in requests before clearing the cache.
    await openPage(page, "about:blank", {
      state: "server",
      waitUntil: "commit",
    });
    await network.send("Network.clearBrowserCache");
    await keepReport(
      sample,
      result,
      await navigation(lighthousePage, url, { config, flags }),
      url,
    );
    Object.assign(result.numbers, traffic.bytes(await loadWindow(page)));
  });
  await runCase("warm", url, async (result) => {
    await keepReport(
      sample,
      result,
      await navigation(lighthousePage, url, { config, flags }),
      url,
    );
    Object.assign(result.numbers, traffic.bytes(await loadWindow(page)));
  });

  const end = new URL(target.path, origin).href;
  await runCase("change", url, async (result) => {
    result.change = { from: target.change.from, to: target.path };
    await goto(page, new URL(target.change.from, origin).href);
    const scope = await target.change.openScope(page);
    const link = scope.getByRole(...named("link", target.change.link));
    await whenHydrated(link);
    const observer = await observePageChange(
      link,
      SITE_COPY.breadcrumbs,
      SITE_COPY.loading,
    );
    try {
      // Lighthouse exposes accessibility and SEO on navigation and snapshot.
      const timespanCategories = onlyCategories.filter((id) => {
        const { [id]: category } = defaultConfig.categories ?? {};
        return category?.supportedModes?.includes("timespan") === true;
      });
      let timespan: Awaited<ReturnType<typeof startTimespan>> | undefined;
      if (timespanCategories.length > 0) {
        timespan = await startTimespan(lighthousePage, {
          config,
          flags: {
            ...flags,
            onlyCategories: timespanCategories,
            throttlingMethod: "provided",
          },
        });
      }
      try {
        await click(link, { state: "pending" });
        await page.waitForURL(end, { timeout: PAGE_CHANGE_TIMEOUT_MS });
        await expect(
          target.marker(page),
          "page change destination check",
        ).toBeVisible();
        const observation = await observer.finish(end);
        Object.assign(
          result.numbers,
          observation.numbers,
          traffic.bytes(observation),
        );
      } finally {
        if (timespan !== undefined) {
          await keepReport(sample, result, await timespan.endTimespan(), end);
        }
        if (await observer.viewportChanged()) {
          result.failures.push(
            "viewport check: viewport changed during the timespan",
          );
        }
      }
    } finally {
      await observer.close();
    }
    if (end !== url) {
      await checkContent(page, "home", lighthousePages(seed).home, seed);
      await goto(page, url);
    }
  });

  if (run.category === "performance") {
    return;
  }

  await runCase("snapshot", url, async (result) => {
    await goto(page, url);
    if (target.dialog === undefined) {
      await keepReport(
        sample,
        result,
        await snapshot(lighthousePage, {
          config,
          flags: { ...flags, throttlingMethod: "provided" },
        }),
        url,
      );
      return;
    }
    const open = page.getByRole(...named("button", target.dialog.open));
    await click(open);
    const dialog = page.getByRole(...named("dialog", target.dialog.name));
    await expect(dialog, "snapshot state check").toBeVisible();
    await keepReport(
      sample,
      result,
      await snapshot(lighthousePage, {
        config,
        flags: { ...flags, throttlingMethod: "provided" },
      }),
      url,
    );
    await press(page, "Escape");
    await expect(dialog).toBeHidden();
  });
}

async function signIn(
  context: BrowserContext,
  page: Page,
  account: Parameters<typeof logIn>[1],
): Promise<void> {
  try {
    await logIn(page, account);
  } catch (problem) {
    throw new Error(
      `session check: sign-in did not reach Home (${page.url()})`,
      { cause: problem },
    );
  }
  expect(
    await context.cookies(),
    "session check: expected a cookie after sign-in",
  ).not.toHaveLength(0);
}

test.describe("page measurements with Lighthouse", () => {
  for (const pageName of pages) {
    for (const profile of PROFILE.options.filter(
      (name) => run.profile === undefined || name === run.profile,
    )) {
      for (let index = 1; index <= run.samples; index += 1) {
        const number = index;

        test(
          `${pageName} / ${profile} / sample ${number}`,
          { tag: "@lighthouse" },
          async ({ testData, clientAddress, baseURL }, testInfo) => {
            const sample: Sample = {
              page: pageName,
              profile,
              sample: number,
              cases: [],
              failures: [],
            };
            try {
              requireTestCondition(
                baseURL !== undefined,
                "Lighthouse needs the system server address",
              );
              const seed = await seedPages(testData);
              await withLighthouseBrowser(
                profile,
                baseURL,
                clientAddress,
                async (browser) => {
                  sample.browser = browser.version;
                  try {
                    if (!SIGNED_OUT_PAGE.safeParse(pageName).success) {
                      await signIn(
                        browser.page.context(),
                        browser.page,
                        testData.account,
                      );
                    }
                    await measure(browser, sample, baseURL, seed);
                  } finally {
                    const recorded = new Set(
                      sample.cases.flatMap(
                        ({ failures: caseFailures }) => caseFailures,
                      ),
                    );
                    sample.failures.push(
                      ...browser.problems.filter(
                        (problem) => !recorded.has(problem),
                      ),
                    );
                  }
                },
              );
            } catch (problem) {
              sample.failures.push(String(problem));
            }
            const failures = await reportSample(sample, testInfo);
            expect(failures, "lighthouse run checks").toStrictEqual([]);
          },
        );
      }
    }
  }
});
