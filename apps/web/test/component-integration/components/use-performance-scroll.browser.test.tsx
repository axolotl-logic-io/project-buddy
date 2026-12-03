// "use_case_follow_latest_messages" in use-cases/performances.md, in Chromium
// and WebKit: the active performance follows its newest message and
// reply while the user stays at the end, and keeps their place while they
// read earlier ones. No clock paces these tests: each waits for the
// browser's own frames and scroll events.

import { afterEach, describe, expect, onTestFinished, test, vi } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { sendMessageAction } from "@/performances/performance-actions.ts";
import type { PerformanceMessage } from "@/performances/performance-store.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { questIdFixture, userIdFixture } from "../../support/id-fixtures.ts";
import { matching } from "../../support/matchers.mts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  nextRenderingUpdate,
  PHONE_VIEWPORT,
  reduceMotion,
  settled,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import {
  performanceView,
  sentMessage,
} from "../performances/performance-test-kit.tsx";

vi.mock(import("next/navigation"), () => import("./router-test-kit.ts"));

const QUEST_ID = questIdFixture();
const VIEWER = userIdFixture();
const MESSAGE = "Continue";
const LONG_TEXT = Array.from(
  { length: 50 },
  (_, index) =>
    `Paragraph ${index.toString(10)}. An earlier part of the performance.`,
).join("\n\n");
const firstParagraph = page.getByText(
  "Paragraph 0. An earlier part of the performance.",
  { exact: true },
);
const VIEWPORT_STEP = 100;
const READING_STEP = 200;
const KEYBOARD_HEIGHT = 400;
// How far Firefox moved the visual viewport on a wheel step (Firefox 149).
const VIEWPORT_JITTER = -0.23;
const WHEEL_STEP = 120;
const TOUCH_START_Y = 200;
const TOUCH_MOVE_Y = 300;
const HISTORY: readonly PerformanceMessage[] = [
  sentMessage("Tell me everything", LONG_TEXT),
];

const composer = page.getByRole(...named("textbox", PERFORMANCE_COPY.message));

function bottomGap(): number {
  return (
    document.documentElement.scrollHeight - window.innerHeight - window.scrollY
  );
}

function view(entries: readonly PerformanceMessage[]): React.JSX.Element {
  return performanceView({
    questId: QUEST_ID,
    viewer: VIEWER,
    entries,
  });
}

async function openPerformance(
  entries: readonly PerformanceMessage[] = HISTORY,
): Promise<Awaited<ReturnType<typeof render>>> {
  const screen = await render(view(entries));
  await settled();
  return screen;
}

function transcript(): Element {
  return page.getByRole("list", { includeHidden: true }).element();
}

function grow(): void {
  transcript().append(
    Object.assign(document.createElement("div"), { textContent: LONG_TEXT }),
  );
}

// WebKit emits scrollend during keyboard-scroll animation, not just after it.
// Measure preservation only once the browser's own navigation has stopped.
async function finishBrowserScroll(): Promise<void> {
  const before = window.scrollY;
  await nextRenderingUpdate();
  if (window.scrollY !== before) {
    await finishBrowserScroll();
  }
}

function scrolled(): Promise<void> {
  return new Promise<void>((resolve) => {
    window.addEventListener(
      "scroll",
      () => {
        resolve();
      },
      { once: true },
    );
  });
}

async function readEarlier(): Promise<number> {
  const y = Math.floor(window.scrollY / 2);
  const moved = scrolled();
  window.scrollTo({ top: y, behavior: "instant" });
  // Await the browser's scroll event before more content arrives.
  await moved;
  return window.scrollY;
}

// A visual viewport the test resizes, as a phone's keyboard does.
function stubVisualViewport(height: number): EventTarget & {
  height: number;
  offsetTop: number;
} {
  const viewport = Object.assign(new EventTarget(), { height, offsetTop: 0 });
  vi.stubGlobal("visualViewport", viewport);
  return viewport;
}

describe("use performance scroll", () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.mocked(sendMessageAction).mockReset();
    await setViewport(LAPTOP_VIEWPORT);
  });

  describe("use_case_follow_latest_messages", () => {
    test.for([LAPTOP_VIEWPORT, PHONE_VIEWPORT])(
      "opens at the latest reply, follows a message and its reply, and keeps an earlier reading place at $width px",
      {
        tags: ["visual-pointer"],
      },
      async (size) => {
        await setViewport(size);
        const reply = Promise.withResolvers<string | undefined>();
        vi.mocked(sendMessageAction).mockReturnValueOnce(reply.promise);
        const screen = await openPerformance();

        await expect.element(firstParagraph).toBeInTheDocument();
        await expect.poll(bottomGap).toBeLessThanOrEqual(1);
        expect(window.scrollY).toBeGreaterThan(0);

        // Sending a message from an earlier place brings the message into view.
        await composer.fill(MESSAGE);
        await readEarlier();
        await page.getByRole(...named("button", PERFORMANCE_COPY.send)).click();

        await expect
          .element(page.getByText(MESSAGE, { exact: true }))
          .toBeVisible();
        await expect.poll(bottomGap).toBeLessThanOrEqual(1);

        // The reply arrives with the page's refresh, and comes into view.
        const answered = [
          ...HISTORY,
          sentMessage(MESSAGE, `First reply.\n\n${LONG_TEXT}`),
        ];
        reply.resolve(undefined);
        await screen.rerender(view(answered));

        await expect
          .element(page.getByText("First reply.", { exact: true }))
          .toBeInTheDocument();
        await expect.poll(bottomGap).toBeLessThanOrEqual(1);

        // Reading earlier, a later reply doesn't move the reader.
        const readingY = await readEarlier();
        await screen.rerender(
          view([
            ...answered,
            sentMessage("More", `Second reply.\n\n${LONG_TEXT}`, "Sam"),
          ]),
        );

        await expect
          .element(page.getByText("Second reply.", { exact: true }))
          .toBeInTheDocument();

        await nextRenderingUpdate();

        expect(window.scrollY).toBe(readingY);

        // Back at the end, following resumes.
        const atEnd = scrolled();
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant",
        });
        await atEnd;
        grow();
        await nextRenderingUpdate();

        expect(bottomGap()).toBeLessThanOrEqual(1);
      },
    );

    test("content shrinking at the end keeps following later growth", {
      tags: ["discoverability"],
    }, async () => {
      await openPerformance();

      await expect.element(firstParagraph).toBeInTheDocument();
      await expect.poll(bottomGap).toBeLessThanOrEqual(1);

      await nextRenderingUpdate();
      const extra = Object.assign(document.createElement("div"), {
        textContent: LONG_TEXT,
      });
      transcript().append(extra);
      await nextRenderingUpdate();

      expect(bottomGap()).toBeLessThanOrEqual(1);

      const expandedY = window.scrollY;
      extra.remove();
      await nextRenderingUpdate();

      expect(window.scrollY).toBeLessThan(expandedY);
      expect(bottomGap()).toBeLessThanOrEqual(1);

      transcript().append(extra);
      await nextRenderingUpdate();

      expect(bottomGap()).toBeLessThanOrEqual(1);
    });

    test("content that shrinks and regrows before a frame keeps following", {
      tags: ["discoverability"],
    }, async () => {
      await openPerformance();

      await expect.element(firstParagraph).toBeInTheDocument();
      await expect.poll(bottomGap).toBeLessThanOrEqual(1);

      const extra = Object.assign(document.createElement("div"), {
        textContent: LONG_TEXT,
      });
      transcript().append(extra);
      await nextRenderingUpdate();

      expect(bottomGap()).toBeLessThanOrEqual(1);

      // A sent message gives way to its reply: the page shrinks, the browser
      // clamps the reader upward on a layout read, and the reply grows the
      // page again before the clamp's scroll event arrives.
      extra.remove();

      expect(bottomGap()).toBeLessThanOrEqual(1);

      grow();
      await nextRenderingUpdate();

      expect(bottomGap()).toBeLessThanOrEqual(1);
    });

    const keyboards = [
      {
        keyboard: "visual",
        prepare: () => {
          const viewport = stubVisualViewport(PHONE_VIEWPORT.height);
          return async (focusScroll: () => void): Promise<void> => {
            viewport.height = KEYBOARD_HEIGHT;
            viewport.dispatchEvent(new Event("resize"));
            focusScroll();
            await nextRenderingUpdate();
          };
        },
      },
      {
        keyboard: "layout",
        prepare:
          () =>
          async (focusScroll: () => void): Promise<void> => {
            window.addEventListener("resize", focusScroll, { once: true });
            await setViewport({
              width: PHONE_VIEWPORT.width,
              height: KEYBOARD_HEIGHT,
            });
            await nextRenderingUpdate();
          },
      },
    ];

    test.for(keyboards)(
      "composer focus keeps the reading place through $keyboard keyboard resizing and growth",
      {
        tags: ["discoverability"],
      },
      async ({ prepare }) => {
        await setViewport(PHONE_VIEWPORT);
        await nextRenderingUpdate();
        const openKeyboard = prepare();
        await openPerformance();

        await expect.element(firstParagraph).toBeInTheDocument();
        await expect.poll(bottomGap).toBeLessThanOrEqual(1);

        await nextRenderingUpdate();
        const readingY = await readEarlier();
        composer.element().focus({ preventScroll: true });
        // The browser's own focus scrolling as the keyboard opens, before
        // the reading place is restored.
        function focusScroll(): void {
          window.scrollTo({
            top: readingY + READING_STEP,
            behavior: "instant",
          });
        }
        await openKeyboard(focusScroll);

        expect(window.scrollY).toBe(readingY);

        grow();
        await nextRenderingUpdate();

        expect(window.scrollY).toBe(readingY);

        globalThis.dispatchEvent(
          new WheelEvent("wheel", { deltaY: WHEEL_STEP }),
        );
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant",
        });
        await nextRenderingUpdate();
        grow();
        await nextRenderingUpdate();

        expect(bottomGap()).toBeLessThanOrEqual(1);
      },
    );

    test("upward input on a short performance doesn't stop later following", {
      tags: ["discoverability"],
    }, async () => {
      await openPerformance([]);
      await nextRenderingUpdate();

      expect(window.scrollY).toBe(0);

      globalThis.dispatchEvent(
        new WheelEvent("wheel", { deltaY: -WHEEL_STEP }),
      );
      const growth = document.createElement("div");
      // Late media taller than the screen, even a wide one.
      growth.style.height = `${(window.innerHeight * 2).toString(10)}px`;
      transcript().append(growth);
      await nextRenderingUpdate();

      expect(window.scrollY).toBeGreaterThan(0);
      expect(bottomGap()).toBeLessThanOrEqual(1);
    });

    const navigations = [
      {
        navigation: "scrollbar",
        navigate: (): void => {
          document.documentElement.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
          );
        },
      },
      {
        navigation: "link",
        navigate: (): void => {
          const link = document.createElement("a");
          link.href = "#latest";
          document.body.append(link);
          link.dispatchEvent(new MouseEvent("click", { bubbles: true }));
          link.remove();
        },
      },
    ];

    test.for(navigations)(
      "$navigation back to the end after composer focus resumes following",
      {
        tags: ["navigation-context"],
      },
      async ({ navigate }) => {
        await openPerformance();

        await expect.element(firstParagraph).toBeInTheDocument();
        await expect.poll(bottomGap).toBeLessThanOrEqual(1);

        await readEarlier();
        composer.element().focus({ preventScroll: true });
        navigate();
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant",
        });
        await nextRenderingUpdate();
        grow();
        await nextRenderingUpdate();

        expect(bottomGap()).toBeLessThanOrEqual(1);
      },
    );

    const gestures = [
      {
        input: "wheel",
        start: (): void => {
          globalThis.dispatchEvent(
            new WheelEvent("wheel", { deltaY: -WHEEL_STEP }),
          );
        },
      },
      {
        input: "touch",
        start: (): void => {
          globalThis.dispatchEvent(
            Object.assign(new Event("touchstart"), {
              touches: [{ clientY: TOUCH_START_Y }],
            }),
          );
          globalThis.dispatchEvent(
            Object.assign(new Event("touchmove"), {
              touches: [{ clientY: TOUCH_MOVE_Y }],
            }),
          );
        },
      },
      {
        input: "keyboard",
        start: (): void => {
          globalThis.dispatchEvent(
            new KeyboardEvent("keydown", { key: "PageUp" }),
          );
        },
      },
    ];

    test.for(gestures)(
      "$input pauses following before its scroll event and a queued viewport update",
      {
        tags: ["visual-pointer"],
      },
      async ({ start }) => {
        const viewport = stubVisualViewport(window.innerHeight);
        await openPerformance();

        await expect.element(firstParagraph).toBeInTheDocument();
        await expect.poll(bottomGap).toBeLessThanOrEqual(1);

        await nextRenderingUpdate();
        const y = window.scrollY;
        // Queue a keyboard restoration, then start upward navigation in the
        // same task, with no document scroll event yet.
        viewport.height -= VIEWPORT_STEP;
        viewport.dispatchEvent(new Event("resize"));
        start();
        // Late growth while the gesture has begun but its scroll hasn't
        // arrived neither pulls the page down nor restores the old place.
        grow();
        await nextRenderingUpdate();

        expect(window.scrollY).toBe(y);

        const readingY = y - READING_STEP;
        window.scrollTo({ top: readingY, behavior: "instant" });
        viewport.height -= VIEWPORT_STEP;
        viewport.dispatchEvent(new Event("resize"));
        globalThis.dispatchEvent(
          new WheelEvent("wheel", { deltaY: -WHEEL_STEP }),
        );
        await nextRenderingUpdate();

        expect(window.scrollY).toBe(readingY);
      },
    );

    test("the browser's own PageUp survives growth and composer focus", {
      tags: ["discoverability"],
    }, async () => {
      await openPerformance();

      await expect.element(firstParagraph).toBeInTheDocument();
      await expect.poll(bottomGap).toBeLessThanOrEqual(1);

      await nextRenderingUpdate();
      const bottom = window.scrollY;
      const ended = new Promise<void>((resolve) => {
        window.addEventListener(
          "scrollend",
          () => {
            resolve();
          },
          { once: true },
        );
      });
      await userEvent.keyboard("{PageUp}");
      await ended;
      await finishBrowserScroll();

      await expect.poll(() => window.scrollY).toBeLessThan(bottom);

      await nextRenderingUpdate();
      const readingY = window.scrollY;
      grow();
      await nextRenderingUpdate();

      expect(window.scrollY).toBe(readingY);

      composer.element().focus();
      await nextRenderingUpdate();

      expect(window.scrollY).toBe(readingY);
    });

    test("the browser's own wheel survives growth and composer focus", {
      tags: ["discoverability"],
    }, async () => {
      // Recording tools can add a sibling iframe outside the test surface.
      const auxiliary = document.createElement("iframe");
      window.parent.document.body.append(auxiliary);
      onTestFinished(() => {
        auxiliary.remove();
      });
      await openPerformance();

      await expect.element(firstParagraph).toBeInTheDocument();
      await expect.poll(bottomGap).toBeLessThanOrEqual(1);

      await nextRenderingUpdate();
      const bottom = window.scrollY;
      const ended = new Promise<void>((resolve) => {
        window.addEventListener(
          "scrollend",
          () => {
            resolve();
          },
          { once: true },
        );
      });
      await commands.wheelUp();
      await ended;

      await expect.poll(() => window.scrollY).toBeLessThan(bottom);

      await nextRenderingUpdate();
      const readingY = window.scrollY;
      grow();
      await nextRenderingUpdate();

      // WebKit can carry on upward after scrollend between wheel segments.
      // The browser's own scrolling must not pull the reader down.
      expect(window.scrollY).toBeLessThanOrEqual(readingY);

      composer.element().focus();
      await nextRenderingUpdate();

      expect(window.scrollY).toBeLessThanOrEqual(readingY);
    });

    test("the phone keyboard keeps the composer above it, following at the end and keeping an earlier place", {
      tags: ["discoverability"],
    }, async () => {
      await setViewport(PHONE_VIEWPORT);
      await nextRenderingUpdate();
      await openPerformance();

      await expect.element(firstParagraph).toBeInTheDocument();
      await expect.poll(bottomGap).toBeLessThanOrEqual(1);
      expect(window.scrollY).toBeGreaterThan(0);

      await composer.click();
      await setViewport({
        width: PHONE_VIEWPORT.width,
        height: KEYBOARD_HEIGHT,
      });

      await expect.poll(bottomGap).toBeLessThanOrEqual(1);
      await expect.element(composer).toBeInViewport({ ratio: 1 });

      await setViewport({
        width: PHONE_VIEWPORT.width,
        height: PHONE_VIEWPORT.height,
      });
      await nextRenderingUpdate();

      await expect.poll(bottomGap).toBeLessThanOrEqual(1);

      grow();
      await nextRenderingUpdate();

      expect(bottomGap()).toBeLessThanOrEqual(1);

      const readingY = await readEarlier();
      await setViewport({
        width: PHONE_VIEWPORT.width,
        height: KEYBOARD_HEIGHT,
      });
      await nextRenderingUpdate();

      expect(window.scrollY).toBe(readingY);
    });

    test("a keyboard that shrinks only the visual viewport raises the composer, with instant scrolling", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(PHONE_VIEWPORT);
      await nextRenderingUpdate();
      const viewport = stubVisualViewport(PHONE_VIEWPORT.height);
      const scroll = vi.spyOn(globalThis, "scrollTo");
      await openPerformance();

      await expect.element(firstParagraph).toBeInTheDocument();
      await expect.poll(bottomGap).toBeLessThanOrEqual(1);

      await composer.click();
      viewport.height = KEYBOARD_HEIGHT;
      viewport.dispatchEvent(new Event("resize"));
      await nextRenderingUpdate();

      await expect
        .poll(() => boxOfNow(composer).bottom)
        .toBeLessThanOrEqual(KEYBOARD_HEIGHT);
      await expect.poll(bottomGap).toBeLessThanOrEqual(1);
      expect(scroll).toHaveBeenCalledWith({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      });

      viewport.height = PHONE_VIEWPORT.height;
      viewport.dispatchEvent(new Event("resize"));
      await nextRenderingUpdate();

      await expect.poll(bottomGap).toBeLessThanOrEqual(1);

      const readingY = await readEarlier();
      viewport.height = KEYBOARD_HEIGHT;
      viewport.dispatchEvent(new Event("resize"));
      await nextRenderingUpdate();

      expect(window.scrollY).toBe(readingY);
    });

    test("a sub-pixel visual viewport scroll leaves wheel scrolling alone", {
      tags: ["visual-pointer"],
    }, async () => {
      const viewport = stubVisualViewport(LAPTOP_VIEWPORT.height);
      await openPerformance();

      await expect.element(firstParagraph).toBeInTheDocument();
      await expect.poll(bottomGap).toBeLessThanOrEqual(1);

      await nextRenderingUpdate();
      // Firefox's wheel scrolling: the visual viewport's scroll, a fraction
      // of a pixel off, arrives before the window's own scroll event.
      const y = Math.floor(window.scrollY / 2);
      const moved = scrolled();
      window.scrollTo({ top: y, behavior: "instant" });
      viewport.offsetTop = VIEWPORT_JITTER;
      viewport.dispatchEvent(new Event("scroll"));
      await moved;
      await nextRenderingUpdate();

      expect(window.scrollY).toBe(y);
    });

    test("with reduced motion, following still scrolls instantly", {
      tags: ["visual-pointer"],
    }, async () => {
      await reduceMotion(true);
      onTestFinished(async () => {
        await reduceMotion(false);
      });
      const scroll = vi.spyOn(globalThis, "scrollTo");
      await openPerformance();

      await expect.poll(bottomGap).toBeLessThanOrEqual(1);

      grow();
      await nextRenderingUpdate();

      expect(bottomGap()).toBeLessThanOrEqual(1);

      const calls: readonly unknown[][] = scroll.mock.calls;

      expect(calls.length).toBeGreaterThan(0);
      expect(calls).toStrictEqual(
        calls.map(() => [matching.objectContaining({ behavior: "instant" })]),
      );
    });
  });
});
