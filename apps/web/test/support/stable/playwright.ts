import {
  expect,
  type Locator,
  type Page,
  type Response,
} from "@playwright/test";
import { HYDRATED_ATTRIBUTE } from "@/components/use-hydrated.ts";
import { nextRenderingUpdate, settle } from "./in-page.ts";

interface ActionOptions {
  // Use pending when the test holds a response or measures an intermediate
  // outcome. Use server when testing HTML that never hydrates.
  readonly state?: "pending" | "server";
}

interface OpenOptions extends ActionOptions {
  // Only tests that hold scripts need to read the document at commit.
  readonly waitUntil?: "commit";
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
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

async function settled(page: Page): Promise<void> {
  await page.evaluate(settle, {});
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
  const { state, ...navigation } = options;
  const response = await page.goto(path, navigation);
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

async function check(target: Locator, checked = true): Promise<void> {
  await act(target, () => target.setChecked(checked));
}

async function select(
  target: Locator,
  value: Parameters<Locator["selectOption"]>[0],
): Promise<void> {
  await act(target, () => target.selectOption(value));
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

async function boxOfNow(target: Locator): Promise<Box> {
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error(`No visible box for ${target}`);
  }
  return box;
}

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
  await page.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight),
  );
  await settled(page);
}

// Performance audits sample the outcome promptly enough to time it. Ordinary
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

async function reduceMotion(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(nextRenderingUpdate);
}

export type { OpenOptions };
export {
  boxOf,
  boxOfNow,
  check,
  click,
  drag,
  fill,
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
  whenHydrated,
};
