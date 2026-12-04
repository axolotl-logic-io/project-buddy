import {
  commands,
  type Locator,
  page,
  server,
  userEvent,
} from "vitest/browser";
import {
  waitForCondition as pollForCondition,
  nextRenderingUpdate as renderFrame,
  settle,
} from "./in-page.ts";

// A screen's size, in CSS px.
interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

// A laptop's screen: the tests' own, Playwright's Desktop Chrome.
const LAPTOP_VIEWPORT: ViewportSize = { width: 1280, height: 720 };

// A phone's screen.
const PHONE_VIEWPORT: ViewportSize = { width: 390, height: 844 };

// An iPhone 15's screen, the phone the compact header ruling
// (`header-links-slot`) is set on.
const IPHONE_15_VIEWPORT: ViewportSize = { width: 393, height: 852 };

// The narrowest screen the site supports: WCAG 1.4.10 (Reflow) asks a page
// to fit 320 CSS px without scrolling sideways.
const NARROWEST_VIEWPORT: ViewportSize = { width: 320, height: 640 };

// The least width and height of a target, in CSS px, by WCAG 2.2's 2.5.8
// (Target Size (Minimum)).
const MINIMUM_TARGET_PX = 24;

// Wait for the document or, when supplied, a particular part's animations.
async function settled(
  target?: Locator | Element | Document,
  description = "The page",
): Promise<void> {
  if (target === undefined) {
    await settle({ description });
  } else if (target instanceof Node) {
    await settle({ target, description });
  } else {
    await settle({ target: target.element(), description });
  }
}

// Sample a box without waiting. An absent element has no box.
function boxOfNow(target: Element | Locator): DOMRect {
  if (target instanceof Element) {
    return target.getBoundingClientRect();
  }
  return target.element().getBoundingClientRect();
}

async function boxOf(target: Element | Locator): Promise<DOMRect> {
  await settled();
  return boxOfNow(target);
}

// Safari's plain Tab skips buttons, radio buttons and native selects.
async function tabForward(): Promise<void> {
  if (server.browser === "webkit") {
    await userEvent.keyboard("{Alt>}{Tab}{/Alt}");
  } else {
    await userEvent.tab();
  }
}

async function nextRenderingUpdate(): Promise<void> {
  await renderFrame();
}

async function waitForCondition(
  name: string,
  condition: () => boolean | Promise<boolean>,
  limit: number,
): Promise<void> {
  await pollForCondition(name, condition, limit);
}

async function reduceMotion(enabled = true): Promise<void> {
  await commands.reduceMotion(enabled);
  await nextRenderingUpdate();
}

const VIEWPORT_DEADLINE_MS = 3000;

async function setViewport({ width, height }: ViewportSize): Promise<void> {
  await page.viewport(width, height);
  if (window.innerWidth !== width || window.innerHeight !== height) {
    const resized = Promise.withResolvers<void>();
    function onResize(): void {
      if (window.innerWidth === width && window.innerHeight === height) {
        resized.resolve();
      }
    }
    window.addEventListener("resize", onResize);
    const timer = setTimeout(() => {
      resized.reject(
        new Error(`Viewport never reached ${width} × ${height} CSS px`),
      );
    }, VIEWPORT_DEADLINE_MS);
    try {
      await resized.promise;
    } finally {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    }
  }
  await settled();
}

// Only motion tests inspect animation objects, while the motion is in progress.
function animationsOf(target: Document | Element = document): Animation[] {
  if (target instanceof Element) {
    return target.getAnimations({ subtree: true });
  }
  return target.getAnimations();
}

async function click(target: Locator | Element): Promise<void> {
  if (target instanceof Element) {
    await userEvent.click(target);
  } else {
    await target.click();
  }
}

async function press(key: string): Promise<void> {
  await userEvent.keyboard(key);
}

// Firefox's ClipboardEvent constructor ignores clipboardData and builds the
// event's data from these two older fields, which Chromium and WebKit ignore.
interface ClipboardEventInitWithData extends ClipboardEventInit {
  readonly dataType: string;
  readonly data: string;
}

// Paste text into target as a paste from the clipboard would, without
// touching the clipboard, which tests running at once share, and with html
// as the copy's rich text when given. Every browser gets the same data from
// one event.
function pasteText(target: Locator, text: string, html?: string): void {
  const types = new Map([["text/plain", text]]);
  if (html !== undefined) {
    types.set("text/html", html);
  }
  const clipboardData = new DataTransfer();
  for (const [type, value] of types) {
    clipboardData.setData(type, value);
  }
  const init: ClipboardEventInitWithData = {
    clipboardData,
    dataType: "text/plain",
    data: text,
    bubbles: true,
    cancelable: true,
  };
  const paste = new ClipboardEvent("paste", init);
  // Firefox's data has only the text, and takes the other types afterwards.
  for (const [type, value] of types) {
    if (paste.clipboardData?.getData(type) !== value) {
      paste.clipboardData?.setData(type, value);
    }
  }
  target.element().dispatchEvent(paste);
}

// Role locators only match controls exposed to the user.
async function shown(target: Locator): Promise<void> {
  await target.findElement();
}

async function checked(target: Locator): Promise<void> {
  await target.and(page.getByRole("radio", { checked: true })).findElement();
}

async function gone(target: Locator): Promise<void> {
  await settled();
  if (target.query() !== null) {
    throw new Error(`${target.toString()} is still present`);
  }
}

export type { ViewportSize };
export {
  animationsOf,
  boxOf,
  boxOfNow,
  checked,
  click,
  gone,
  IPHONE_15_VIEWPORT,
  LAPTOP_VIEWPORT,
  MINIMUM_TARGET_PX,
  NARROWEST_VIEWPORT,
  nextRenderingUpdate,
  PHONE_VIEWPORT,
  pasteText,
  press,
  reduceMotion,
  settled,
  setViewport,
  shown,
  tabForward,
  waitForCondition,
};
