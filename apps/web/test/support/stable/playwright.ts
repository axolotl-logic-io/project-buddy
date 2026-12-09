import {
  expect,
  type Locator,
  type Page,
  type Response,
} from "@playwright/test";
import { HYDRATED_ATTRIBUTE } from "@/components/use-hydrated.ts";
import { type Box, boxOfNow as readBoxNow } from "./box.mts";
import {
  nextRenderingUpdate,
  waitForCondition as pollCondition,
  settle,
} from "./in-page.ts";
import { named } from "./named.ts";

interface ActionOptions {
  // Use pending when the test holds a response or measures an intermediate
  // outcome. Use server when testing HTML that never hydrates.
  readonly state?: "pending" | "server";
}

interface OpenOptions extends ActionOptions {
  // Use commit for a blank document or when a test holds scripts.
  readonly waitUntil?: "commit";
  // A streamed redirect can arrive after the requested document loads.
  readonly destinationUrl?: string;
}

interface Scroll {
  readonly top: number;
  readonly height: number;
}

async function whenHydrated(target: Locator | Page): Promise<void> {
  const selector = `html[${HYDRATED_ATTRIBUTE}]`;
  let mark: Locator;
  if ("page" in target) {
    mark = target.page().locator(selector).locator(target);
  } else {
    mark = target.locator(selector);
  }
  await expect(mark).toBeAttached();
}

interface PageReadiness {
  readonly title?: string;
  readonly destination?: Locator;
}

// Next can delay swapping in the destination metadata after rendering its UI.
async function waitForTitle(page: Page, title: string): Promise<void> {
  await page.waitForFunction((expected) => document.title === expected, title);
}

async function settled(
  page: Page,
  readiness: PageReadiness = {},
): Promise<void> {
  if (readiness.destination !== undefined) {
    await readiness.destination.waitFor({ state: "visible" });
  }
  await page.evaluate(settle, {});
  if (readiness.title !== undefined) {
    await waitForTitle(page, readiness.title);
  }
}

async function act(
  target: Locator | Page,
  action: () => Promise<unknown>,
  state?: ActionOptions["state"],
): Promise<void> {
  if (state !== "server") {
    await whenHydrated(target);
  }
  await action();
  if (state === undefined) {
    if ("page" in target) {
      await settled(target.page());
    } else {
      await settled(target);
    }
  }
}

async function open(
  page: Page,
  path: string,
  options: OpenOptions = {},
): Promise<Response | null> {
  const { destinationUrl, state, ...navigation } = options;
  const response = await page.goto(path, navigation);
  if (destinationUrl !== undefined) {
    await page.waitForURL(destinationUrl);
  }
  if (state === "server" && navigation.waitUntil !== "commit") {
    // The site hides the streamed main content when a no-script refresh
    // will replace it. The complete document makes the content visible.
    await page.getByRole("main").waitFor({ state: "visible" });
    await page.waitForLoadState();
  }
  if (state !== "server") {
    await whenHydrated(page);
  }
  if (state === undefined) {
    await settled(page);
  }
  return response;
}

async function click(
  target: Locator,
  options: Parameters<Locator["click"]>[0] & ActionOptions = {},
): Promise<void> {
  const { state, ...clickOptions } = options;
  await act(target, () => target.click(clickOptions), state);
}

async function fill(
  target: Locator,
  text: string,
  options: ActionOptions = {},
): Promise<void> {
  await act(target, () => target.fill(text), options.state);
  await expect(target).toHaveValue(text);
}

async function fillEditable(target: Locator, text: string): Promise<void> {
  await act(target, () => target.fill(text));
  await expect(target).toHaveText(text, { useInnerText: true });
}

async function check(target: Locator, checked = true): Promise<void> {
  await act(target, () => target.setChecked(checked));
}

async function select(
  target: Locator,
  choice: { readonly label: string },
): Promise<void> {
  await click(target);
  await fill(target, choice.label);
  await click(target.page().getByRole(...named("option", choice.label)));
}

async function press(target: Locator | Page, key: string): Promise<void> {
  if ("page" in target) {
    await act(target, () => target.press(key));
  } else {
    await act(target, () => target.keyboard.press(key));
  }
}

async function tab(page: Page, backwards = false): Promise<void> {
  if (backwards) {
    await press(page, "Shift+Tab");
  } else {
    await press(page, "Tab");
  }
}

async function tabForward(page: Page): Promise<void> {
  await tab(page);
}

async function tap(target: Locator): Promise<void> {
  await act(target, () => target.tap());
}

async function focus(target: Locator): Promise<void> {
  await act(target, () => target.focus());
}

async function drag(
  from: Locator,
  to: Locator,
  options: Parameters<Locator["dragTo"]>[1],
): Promise<void> {
  await act(from, () => from.dragTo(to, options));
}

async function revisit(
  page: Page,
  direction: "back" | "forward" | "reload",
): Promise<void> {
  if (direction === "back") {
    await page.goBack();
  } else if (direction === "forward") {
    await page.goForward();
  } else {
    await page.reload();
  }
  await whenHydrated(page);
  await settled(page);
}

const boxOfNow: typeof readBoxNow = readBoxNow;

async function boxOf(target: Locator): Promise<Box> {
  await settled(target.page());
  return boxOfNow(target);
}

async function scrollOf(page: Page): Promise<Scroll> {
  await settled(page);
  return page.evaluate(() => ({
    top: window.scrollY,
    height: document.documentElement.scrollHeight,
  }));
}

async function scrollToBottom(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await settled(page);
}

// Lighthouse runs sample the outcome promptly enough to time it. Ordinary
// assertions use Playwright's web-first matchers and their retry intervals.
async function measureVisibility(
  target: Locator,
  expected: "visible" | "hidden",
  url?: RegExp,
): Promise<void> {
  const sampleInterval = 2;
  await expect
    .poll(
      (): Promise<boolean> => {
        if (url !== undefined && !url.test(target.page().url())) {
          return Promise.resolve(false);
        }
        if (expected === "hidden") {
          return target.isHidden();
        }
        return target.isVisible();
      },
      { intervals: [sampleInterval] },
    )
    .toBe(true);
}

// The condition runs in Node. Use page.evaluate inside it for observations
// that need the page. Sample again after the browser renders.
async function waitForCondition(
  page: Page,
  name: string,
  condition: () => boolean | Promise<boolean>,
  limit: number,
): Promise<void> {
  await pollCondition(name, condition, limit, () =>
    page.evaluate(nextRenderingUpdate),
  );
}

async function reduceMotion(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(nextRenderingUpdate);
}

export type { OpenOptions, PageReadiness };
export {
  boxOf,
  boxOfNow,
  check,
  click,
  drag,
  fill,
  fillEditable,
  focus,
  measureVisibility,
  open,
  press,
  reduceMotion,
  revisit,
  scrollOf,
  scrollToBottom,
  select,
  settled,
  tab,
  tabForward,
  tap,
  waitForCondition,
  whenHydrated,
};
