// "use_case_send_message" in use-cases/performances.md, in Chromium,
// WebKit and Firefox: a reply while it saves and once it is saved; and the
// composer that makes a message, keeps its draft and offers a retry. What
// the server saves is the server tests'.

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { z } from "zod";
import { dayWords } from "@/components/date-words.ts";
import { sendMessageAction } from "@/performances/performance-actions.ts";
import type { PerformanceMessage } from "@/performances/performance-store.ts";
import { riteFirstMessage } from "@/rites/rite.ts";
import { SIGN_IN_PATH } from "@/routes.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { questIdFixture, userIdFixture } from "../../support/id-fixtures.ts";
import { matching } from "../../support/matchers.mts";
import {
  animationsOf,
  boxOfNow,
  reduceMotion,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import {
  PERFORMANCE,
  performanceView,
  sentMessage,
} from "../performances/performance-test-kit.tsx";
import { applyTheme } from "../themes/theme-test-kit.ts";

vi.mock(import("next/navigation"), () => import("./router-test-kit.ts"));

const QUEST_ID = questIdFixture();
const VIEWER = userIdFixture();
const AUTHOR = "Robin";
const ASKED = "Where next?";
const AGAIN = "And after that?";
// The message the composer sent, by the id it made.
const SENT = z.object({ id: z.string() });

const composer = page.getByRole(...named("textbox", PERFORMANCE_COPY.message));
const send = page.getByRole(...named("button", PERFORMANCE_COPY.send));
const working = page.getByRole("status").filter({
  hasText: PERFORMANCE_COPY.working,
});

function view(entries: readonly PerformanceMessage[]): React.JSX.Element {
  return performanceView({
    questId: QUEST_ID,
    viewer: VIEWER,
    entries,
    author: AUTHOR,
  });
}

// The names of the CSS animations running on the page.
function motions(): string[] {
  return animationsOf()
    .filter((animation) => animation instanceof CSSAnimation)
    .map((animation) => animation.animationName);
}

async function fillAndSend(
  text: string,
  listName = PERFORMANCE.listName,
): Promise<void> {
  await composer.fill(text);
  // The component test mounts without server HTML. When the Markdown
  // renderer first loads, the opening message can move Send under the pointer.
  const opening = riteFirstMessage(PERFORMANCE.rite, { name: listName });
  await page.getByText(opening, { exact: true }).findElement();
  await send.click();
}

// Sends a message whose reply stays coming until the test settles it.
async function sendAndWait(
  text: string,
): Promise<PromiseWithResolvers<string | undefined>> {
  const reply = Promise.withResolvers<string | undefined>();
  vi.mocked(sendMessageAction).mockReturnValueOnce(reply.promise);
  await fillAndSend(text);
  // The test's checks follow once the busy text shows.
  await working.findElement();
  return reply;
}

describe("performance controls", () => {
  // Motion is welcome, so a pending reply would move if anything made it.
  beforeEach(async () => {
    applyTheme("parchment", "dark");
    await reduceMotion(false);
  });

  afterEach(() => {
    vi.mocked(sendMessageAction).mockReset();
  });

  describe("use_case_send_message", () => {
    const endings = [
      {
        ending: "arrives",
        complete: (saving: Awaited<ReturnType<typeof sendAndWait>>): void => {
          saving.resolve(undefined);
        },
      },
      {
        ending: "fails",
        complete: (saving: Awaited<ReturnType<typeof sendAndWait>>): void => {
          saving.reject(new Error("The reply could not be saved"));
        },
      },
    ];

    test.for(endings)(
      "while the reply saves, words beside Send say so, with no picture and nothing moving, until it $ending",
      {
        tags: ["visual-pointer"],
      },
      async ({ complete }) => {
        await render(view([]));
        const saving = await sendAndWait(ASKED);
        const [rule = ""] = PERFORMANCE.rite.replies;
        const shown = page.getByText(rule, { exact: true });

        await expect.element(shown).toBeVisible();
        await expect
          .element(working)
          .toHaveTextContent(PERFORMANCE_COPY.working);
        // On Send's line, and no taller than it.
        expect(boxOfNow(working).left).toBeGreaterThan(boxOfNow(send).right);
        expect(boxOfNow(working).top).toBeGreaterThanOrEqual(
          boxOfNow(send).top,
        );
        expect(boxOfNow(working).bottom).toBeLessThanOrEqual(
          boxOfNow(send).bottom,
        );
        expect(page.getByRole("img").elements()).toStrictEqual([]);
        expect(motions()).toStrictEqual([]);

        const { top } = boxOfNow(shown);
        const below = boxOfNow(composer).top - top;

        complete(saving);

        await expect.element(working).not.toBeInTheDocument();
        expect(boxOfNow(shown).top).toBe(top);
        expect(boxOfNow(composer).top - top).toBe(below);
      },
    );

    test("the saved reply takes the place of the one shown, and nothing moves", {
      tags: ["visual-pointer"],
    }, async () => {
      const screen = await render(view([]));
      const saving = await sendAndWait(ASKED);
      const [rule = ""] = PERFORMANCE.rite.replies;
      const { top } = boxOfNow(page.getByText(rule, { exact: true }));
      // The transcript keeps the room the reply took while it saved.
      const below = boxOfNow(composer).top - top;
      saving.resolve(undefined);

      await expect.element(working).not.toBeInTheDocument();

      const { id } = SENT.parse(
        vi.mocked(sendMessageAction).mock.calls[0]?.[0],
      );

      await screen.rerender(view([sentMessage(ASKED, rule, AUTHOR, id)]));
      const saved = page.getByRole("listitem").getByText(rule, { exact: true });

      await expect.element(saved).toBeVisible();
      expect(page.getByText(rule, { exact: true }).elements()).toHaveLength(1);
      expect(boxOfNow(saved).top).toBe(top);
      expect(boxOfNow(composer).top - top).toBe(below);
    });
  });

  describe("use_case_send_message: on a Dates list", () => {
    const Today = "2026-11-30";
    const listName = "Deadlines";
    const dialog = page.getByRole(
      ...named("dialog", DATES_COPY.dialog.addTitle(listName)),
    );

    test("opens the Add a date dialog on Send, keeps the draft on Cancel and sends it with its day on Add date", {
      tags: ["product-outcome", "keyboard-focus"],
    }, async () => {
      await render(
        performanceView({
          performance: {
            ...PERFORMANCE,
            listType: "date",
            listName,
          },
          questId: QUEST_ID,
          viewer: VIEWER,
          entries: [],
          author: AUTHOR,
          today: Today,
        }),
      );
      await fillAndSend("Book the venue", listName);

      await expect.element(dialog).toBeVisible();
      await expect
        .element(dialog.getByRole(...named("textbox", DATES_COPY.dialog.text)))
        .toHaveValue("Book the venue");
      await expect
        .element(
          dialog.getByRole(...named("button", dayWords(Today, Today).name)),
        )
        .toHaveFocus();
      expect(sendMessageAction).not.toHaveBeenCalled();

      // Cancel sends nothing and keeps the draft.
      await dialog
        .getByRole(...named("button", DATES_COPY.dialog.cancel))
        .click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(composer).toHaveValue("Book the venue");
      await expect.element(composer).toHaveFocus();
      expect(sendMessageAction).not.toHaveBeenCalled();

      vi.mocked(sendMessageAction).mockResolvedValueOnce(undefined);
      await send.click();
      await dialog
        .getByRole(...named("button", dayWords("2026-12-04", Today).name))
        .click();
      await userEvent.click(
        dialog.getByRole(...named("button", DATES_COPY.dialog.add)),
      );

      await expect.element(dialog).not.toBeInTheDocument();
      expect(sendMessageAction).toHaveBeenCalledWith({
        questId: QUEST_ID,
        performanceId: PERFORMANCE.id,
        text: "Book the venue",
        id: matching.any(String),
        reply: { kind: "reply", index: 0 },
        day: "2026-12-04",
      });

      const [rule = ""] = PERFORMANCE.rite.replies;

      await expect.element(page.getByText(rule, { exact: true })).toBeVisible();
      await expect.element(composer).toHaveValue("");
      await expect.element(composer).toHaveFocus();
    });
  });

  describe("the message composer", () => {
    test("shows the message and the rite's reply at once, with Send and Stop off while it saves, then clears", {
      tags: ["product-outcome"],
    }, async () => {
      await render(view([]));

      await expect.element(send).toBeDisabled();

      const reply = await sendAndWait(ASKED);

      expect(sendMessageAction).toHaveBeenCalledWith({
        questId: QUEST_ID,
        performanceId: PERFORMANCE.id,
        text: ASKED,
        id: matching.any(String),
        reply: { kind: "reply", index: 0 },
      });
      await expect
        .element(page.getByText(ASKED, { exact: true }))
        .toBeVisible();

      const [rule] = PERFORMANCE.rite.replies;

      await expect
        .element(page.getByText(rule ?? "", { exact: true }))
        .toBeVisible();
      await expect
        .element(page.getByText(AUTHOR, { exact: true }))
        .toBeVisible();
      await expect.element(composer).toHaveValue("");

      // Typing the next message while waiting can't send it yet.
      await composer.fill(AGAIN);

      await expect.element(send).toBeDisabled();
      await expect
        .element(page.getByRole(...named("button", PERFORMANCE_COPY.stop)))
        .toBeDisabled();

      reply.resolve(undefined);

      await expect.element(working).not.toBeInTheDocument();
      await expect.element(send).toBeEnabled();
      await expect.element(composer).toHaveValue(AGAIN);
      await expect.element(composer).toHaveFocus();
    });

    test("after a failed reply, Retry reply sends the same message and keeps focus in the composer", {
      tags: ["feedback-recovery"],
    }, async () => {
      const screen = await render(view([]));
      const failed = await sendAndWait(ASKED);
      failed.reject(new Error("The reply could not be saved"));

      await expect
        .element(page.getByRole("alert"))
        .toHaveTextContent(PERFORMANCE_COPY.failed);
      await expect.element(composer).toHaveFocus();

      const sent = vi.mocked(sendMessageAction).mock.calls[0]?.[0];

      expect(sent).toBeDefined();

      // The unanswered message survives a reload, with its retry.
      await screen.unmount();
      await render(view([]));

      await expect
        .element(page.getByText(ASKED, { exact: true }))
        .toBeVisible();

      vi.mocked(sendMessageAction).mockResolvedValueOnce(undefined);
      await page.getByRole(...named("button", PERFORMANCE_COPY.retry)).click();

      expect(sendMessageAction).toHaveBeenLastCalledWith(sent);
      await expect
        .element(page.getByRole(...named("button", PERFORMANCE_COPY.retry)))
        .not.toBeInTheDocument();
      await expect.element(composer).toHaveFocus();
    });

    test("when the session has ended, the composer says so and links to sign in", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(sendMessageAction).mockResolvedValueOnce(
        PERFORMANCE_COPY.signedOut,
      );
      await render(view([]));
      await fillAndSend(ASKED);
      const alert = page.getByRole("alert");

      await expect.element(alert).toBeVisible();
      expect(alert.element()).toHaveProperty(
        "textContent",
        expect.stringContaining(PERFORMANCE_COPY.signedOut),
      );
      await expect
        .element(alert.getByRole(...named("link", PERFORMANCE_COPY.signIn)))
        .toHaveAttribute("href", SIGN_IN_PATH);
      await expect
        .element(page.getByRole(...named("button", PERFORMANCE_COPY.retry)))
        .toBeVisible();
    });
  });
});
