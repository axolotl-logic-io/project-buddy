// "use_case_read_formatted_reply" in use-cases/performances.md, in Chromium
// and WebKit: a saved performance whose reply has a heading, emphasis,
// lists, a table, a manual link and a Python block, after a message the
// user typed with Markdown in it. Saving the reply is use_case_send_message's
// to check, and the server tests'. The site's stylesheet comes from
// vitest.browser-setup.ts.

import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PERFORMANCE_ID } from "@/ids.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { questIdFixture, userIdFixture } from "../../support/id-fixtures.ts";
import { codeColors } from "../../support/parts/highlighting/browser.ts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  settled,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import {
  MARKDOWN_REPLY,
  PERFORMANCE,
  performanceView,
  sentMessage,
} from "../performances/performance-test-kit.tsx";
import { applyTheme } from "../themes/theme-test-kit.ts";
import { measureTargets, smallTargets } from "../touch-targets-test-kit.ts";
import { loadCodeHighlighting } from "./code-highlighting-test-kit.ts";

vi.mock(import("next/navigation"), () => import("./router-test-kit.ts"));

const QUEST_ID = questIdFixture();
const VIEWER = userIdFixture();
const AUTHOR = "Robin";
const TYPED = "I typed **this** myself";
const RAW_MARKDOWN = /\*\*|^#|`/mu;
const BOLD = "600";
// How long the reply's code takes to show its colours once Python's
// highlighter is ready, which beforeAll awaits with no clock: Streamdown's
// lazy code-block chunk, one tokenising pass and one React commit, none of
// which the app marks with an event. Over 3 times the worst measured for
// the view this transcript replaced (1192 ms, under heavy load), and under
// the browser test timeout.
const HIGHLIGHTED_RENDER_TIMEOUT_MS = 4000;
const CODE_COLORED: Parameters<typeof expect.poll>[1] = {
  message: "Python is colored by its syntax",
  timeout: HIGHLIGHTED_RENDER_TIMEOUT_MS,
};
const ENTRY = sentMessage(TYPED, MARKDOWN_REPLY, AUTHOR);

// The saved message and its reply.
const entry = page.getByRole("listitem").filter({
  has: page.getByRole(...named("heading", "Beveling an edge", { level: 4 })),
});

function codeColorCount(): number {
  return codeColors(entry.element());
}

// The entry's text other than the message: its author and the reply.
function replyText(): string {
  return entry.element().textContent.replace(TYPED, "");
}

async function openPerformance(
  viewer = VIEWER,
  performance = PERFORMANCE,
): Promise<Awaited<ReturnType<typeof render>>> {
  const screen = await render(
    performanceView({
      performance,
      questId: QUEST_ID,
      viewer,
      entries: [ENTRY],
      author: AUTHOR,
    }),
  );
  // The test's checks follow once the saved reply shows.
  await entry.findElement();
  return screen;
}

describe("performance transcript", () => {
  beforeAll(async () => {
    await loadCodeHighlighting("python");
  });

  beforeEach(() => {
    applyTheme("parchment", "dark");
  });

  afterEach(async () => {
    await setViewport(LAPTOP_VIEWPORT);
  });

  describe("use_case_perform_rite", () => {
    test("the rite's first message opens the performance, naming the list", {
      tags: ["discoverability"],
    }, async () => {
      await openPerformance();

      await expect
        .element(
          page.getByText(
            "Let’s brainstorm for Bench. What comes to mind first?",
          ),
        )
        .toBeVisible();
    });
  });

  describe("use_case_read_formatted_reply", () => {
    test("headings, emphasis, lists, tables and code are formatted, and the message is as typed", {
      tags: ["discoverability"],
    }, async () => {
      await openPerformance();

      await expect
        .element(entry.getByRole("emphasis"))
        .toHaveTextContent("rounds");
      await expect
        .element(
          entry
            .getByRole("listitem")
            .filter({ hasText: "Press" })
            .getByText("Ctrl+B"),
        )
        .toHaveStyle({ fontWeight: BOLD });

      const lists = entry.getByRole("list").elements();

      expect(
        lists.map((list) => [list.tagName, list.children.length]),
      ).toStrictEqual([
        ["OL", 2],
        ["UL", 2],
      ]);
      await expect
        .element(entry.getByRole(...named("cell", "Bevel")))
        .toBeVisible();
      await expect.poll(codeColorCount, CODE_COLORED).toBeGreaterThan(1);
      await expect
        .element(entry.getByRole("code").filter({ hasText: "import bpy" }))
        .toMatchTextContent("import bpy");
      // The reply shows no raw marks; the message shows them as typed.
      expect(replyText()).not.toMatch(RAW_MARKDOWN);
      await expect
        .element(entry.getByText(TYPED, { exact: true }))
        .toBeVisible();
    });

    test.for([LAPTOP_VIEWPORT, NARROWEST_VIEWPORT])(
      "at $width px, names come before messages, the reply follows with no head, and the composer's targets are usable",
      {
        tags: ["visual-pointer"],
      },
      async (viewport) => {
        await setViewport(viewport);
        await openPerformance();

        await expect.poll(codeColorCount, CODE_COLORED).toBeGreaterThan(1);

        const name = entry.getByText(AUTHOR, { exact: true });
        const typed = entry.getByText(TYPED, { exact: true });
        await settled();

        expect(boxOfNow(name).bottom).toBeLessThanOrEqual(boxOfNow(typed).top);
        expect(boxOfNow(typed).bottom).toBeLessThanOrEqual(
          boxOfNow(entry.getByRole("heading", { level: 4 })).top,
        );
        // The reply has no head: no picture and no name over it.
        expect(entry.getByRole("img").elements()).toStrictEqual([]);
        // The reply's text starts where the message's does.
        expect(
          boxOfNow(
            entry.getByRole("paragraph").filter({ hasText: "hard edge" }),
          ).left,
        ).toBe(boxOfNow(typed).left);

        // With a draft, every composer button can be used.
        await page
          .getByRole(...named("textbox", PERFORMANCE_COPY.message))
          .fill("And the next edge?");

        expect(smallTargets(await measureTargets())).toStrictEqual([]);
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          viewport.width,
        );
      },
    );

    test("an unsent draft stays in this browser for the viewer and performance until sent", {
      tags: ["product-outcome"],
    }, async () => {
      const first = await openPerformance();
      const composer = page.getByRole(
        ...named("textbox", PERFORMANCE_COPY.message),
      );
      await composer.fill("Half a thought");

      // Reopened, the draft is back, and the reply looks the same.
      await first.unmount();
      const second = await openPerformance();

      await expect.element(composer).toHaveValue("Half a thought");
      expect(replyText()).not.toMatch(RAW_MARKDOWN);

      // Another viewer in this browser, and another performance, start with
      // an empty composer.
      await second.unmount();
      const third = await openPerformance(userIdFixture());

      await expect.element(composer).toHaveValue("");

      await third.unmount();
      await openPerformance(VIEWER, {
        ...PERFORMANCE,
        id: PERFORMANCE_ID.parse(crypto.randomUUID()),
      });

      await expect.element(composer).toHaveValue("");
    });
  });
});
