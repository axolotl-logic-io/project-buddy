import { WORK, BREAK, FIFTY_TEN, currentTimerProviderFixture, invalidTimerPageFixture, visualTimerFixture, visualTimer2Fixture } from "../../../../stories/fixtures/components/timer/visual-timer.fixture.tsx";
import { chooseOption } from "../../../support/stable/combobox.browser.ts";
// Timer components and page rendering with a controlled clock and router.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { readSprintWordsAction } from "@/actions/timer/sprint-action.ts";
import TimerPage from "@/app/timer/[work]/[break]/[start]/page.tsx";
import { USER_ID } from "@/shared/domain/ids.ts";
import type { SprintWords } from "@/shared/domain/timer/sprints.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";
import { THEMES } from "@/shared/presentation/themes/themes.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";
import {
  effects,
  listenForSounds,
} from "../../../support/sound-test-kit.ts";
import {
  animationsOf,
  boxOfNow,
  LAPTOP_VIEWPORT,
  reduceMotion,
  settled,
  setViewport,
  tabForward,
  type ViewportSize,
} from "../../../support/stable/browser.ts";
import { named } from "../../../support/stable/named.ts";
import { pushTimerRoute } from "../../../support/timer/timer-router.ts";
import {
  countdown,
  minutesAfter,
  phaseHeading,
  progressShown,
  renderSetup,
  renderTimer,
  SETUP_TIMER_PATH,
  T,
  timerIllustration,
} from "../../../support/timer/timer-test-kit.tsx";

vi.mock(
  import("next/navigation"),
  () => import("../../../support/timer/timer-router.ts"),
);
vi.mock(import("@/server/auth/current-user.ts"), () => ({
  requireUser: vi.fn<
    typeof import("@/server/auth/current-user.ts").requireUser
  >(() =>
    Promise.resolve({
      id: USER_ID.parse("00000000-0000-4000-8000-000000000001"),
      email: "timer@example.test",
      role: "user",
      sessionEpoch: 0,
      name: "Wren",
      accountState: "signed_up",
      timeZone: "UTC",
    }),
  ),
}));

const ONE_SECOND_MS = 1000;
const HALF_MINUTE_MS = 30_000;


const CYCLE: number = WORK + BREAK;

// The lengths each menu offers, in minutes.
const WORK_MENU = ["10", "15", "25", "30", "45", "50", "60", "120"];
const BREAK_MENU = ["3", "5", "10", "15", "25", "30", "45", "50", "60", "120"];
const JOINED_AT = 55;
const REFRESHED_AT = 56;
const RESUMED_AT = 125;
const TWO_HOURS = 120;
const NARROWEST_PX = 320;
const PHONE_PX = 390;
const PHONE_HEIGHT = 700;
const NARROW_TIMER_VIEWPORT: ViewportSize = {
  width: PHONE_PX,
  height: LAPTOP_VIEWPORT.height,
};
const SHORT_TIMER_VIEWPORT: ViewportSize = { width: PHONE_PX, height: 440 };
const PHONE_LAYOUTS = [
  { colorScheme: "light", width: NARROWEST_PX },
  { colorScheme: "light", width: PHONE_PX },
  { colorScheme: "dark", width: NARROWEST_PX },
  { colorScheme: "dark", width: PHONE_PX },
] as const;

// The tests' start time, as a clock.
function startTime(): number {
  return T;
}

function halfMinuteIntoWork(): number {
  return T + HALF_MINUTE_MS;
}

function workSelect(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("combobox", TIMER_COPY.workLabel));
}

function breakSelect(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("combobox", TIMER_COPY.breakLabel));
}

async function offeredMinutes(
  field: ReturnType<typeof page.getByRole>,
): Promise<string[]> {
  await field.click();
  const options = page
    .getByRole("option")
    .elements()
    .map((option) => option.textContent);
  await userEvent.keyboard("{Escape}");
  return options;
}

interface TimerPlacement {
  readonly viewport: ViewportSize;
  readonly main: DOMRect;
  readonly timer: DOMRect;
  readonly illustrationWidth: number;
  readonly documentSize: ViewportSize;
}

async function timerPlacementAt(
  viewport: ViewportSize,
): Promise<TimerPlacement> {
  await setViewport(viewport);
  await settled();
  const illustration = boxOfNow(timerIllustration());
  const boxes = [
    illustration,
    boxOfNow(countdown()),
    boxOfNow(phaseHeading("Work")),
    boxOfNow(page.getByText(TIMER_COPY.next("break"), { exact: true })),
  ];
  const left = Math.min(...boxes.map((box) => box.left));
  const right = Math.max(...boxes.map((box) => box.right));
  const top = Math.min(...boxes.map((box) => box.top));
  const bottom = Math.max(...boxes.map((box) => box.bottom));

  return {
    viewport,
    main: boxOfNow(page.getByRole("main")),
    timer: new DOMRect(left, top, right - left, bottom - top),
    illustrationWidth: illustration.width,
    documentSize: {
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    },
  };
}

describe("visual Timer", () => {
  beforeEach(() => {
    sessionStorage.clear();
    pushTimerRoute.mockReset();
  });

  describe("Feature: Visual work and break timer", () => {
    test.each(THEMES)(
      "keeps the %s Timer steady when sprint words load",
      async (theme) => {
        applyTheme(theme);
        await setViewport(SHORT_TIMER_VIEWPORT);
        const sprintWords = Promise.withResolvers<SprintWords>();
        vi.mocked(readSprintWordsAction).mockReturnValueOnce(
          sprintWords.promise,
        );
        const account = USER_ID.parse(crypto.randomUUID());
        await render(
          currentTimerProviderFixture({ account, startTime }),
        );
        const sprint = page.getByText(TIMER_COPY.thisSprint(0), {
          exact: true,
        });

        await expect.element(countdown()).toHaveTextContent("50:00");
        await expect.element(sprint).not.toBeInTheDocument();

        await settled();
        const illustration = boxOfNow(timerIllustration());
        const time = boxOfNow(countdown().element());

        sprintWords.resolve({
          timeZone: "UTC",
          msUntilNextDay: minutesAfter(FIFTY_TEN, CYCLE) - T,
          sprints: [],
        });

        await expect.element(sprint).toBeVisible();

        await settled();

        expect(boxOfNow(timerIllustration()).toJSON()).toStrictEqual(
          illustration.toJSON(),
        );
        expect(boxOfNow(countdown().element()).toJSON()).toStrictEqual(
          time.toJSON(),
        );
      },
    );

    test("configures a fresh Timer", async () => {
      await renderSetup();

      await expect.element(workSelect()).toHaveValue(TIMER_COPY.minutes(WORK));
      await expect
        .element(breakSelect())
        .toHaveValue(TIMER_COPY.minutes(BREAK));
      await expect(offeredMinutes(workSelect())).resolves.toStrictEqual(
        WORK_MENU.map((minutes) => TIMER_COPY.minutes(Number(minutes))),
      );
      await expect(offeredMinutes(breakSelect())).resolves.toStrictEqual(
        BREAK_MENU.map((minutes) => TIMER_COPY.minutes(Number(minutes))),
      );
    });

    describe("use_case_timer_follow_cycle", () => {
      test("repeats at exact boundaries", {
        tags: ["feedback-recovery"],
      }, async () => {
        const { returnToTabAt } = await renderTimer(FIFTY_TEN);

        returnToTabAt(minutesAfter(FIFTY_TEN, WORK));

        await expect.element(phaseHeading("Break")).toBeVisible();
        await expect.element(countdown()).toHaveTextContent("10:00");

        const status = page
          .getByRole(...named("region", TIMER_COPY.displayLabel))
          .getByRole("status");

        await expect.element(status).toHaveTextContent("Break time.");
        expect(progressShown()).toBe(0);

        returnToTabAt(minutesAfter(FIFTY_TEN, WORK) + ONE_SECOND_MS);

        await expect.element(countdown()).toHaveTextContent("09:59");
        await expect.element(status).toHaveTextContent("Break time.");

        returnToTabAt(minutesAfter(FIFTY_TEN, CYCLE));

        await expect.element(phaseHeading("Work")).toBeVisible();
        await expect.element(countdown()).toHaveTextContent("50:00");
        await expect.element(status).toHaveTextContent("Work time.");
        expect(progressShown()).toBe(0);
      });

      test("plays a sound as each period begins", async () => {
        const played = listenForSounds();
        const { returnToTabAt } = await renderTimer(FIFTY_TEN);

        await expect.element(phaseHeading("Work")).toBeVisible();
        expect(played()).toStrictEqual([]);

        returnToTabAt(minutesAfter(FIFTY_TEN, WORK));

        await expect.element(phaseHeading("Break")).toBeVisible();
        await expect.poll(played).toStrictEqual(effects("break-begins"));

        returnToTabAt(minutesAfter(FIFTY_TEN, WORK) + ONE_SECOND_MS);

        await expect.element(countdown()).toHaveTextContent("09:59");

        // A background tab that reads its clock a little late still hears it.
        returnToTabAt(minutesAfter(FIFTY_TEN, CYCLE) + HALF_MINUTE_MS);

        await expect.element(phaseHeading("Work")).toBeVisible();
        await expect
          .poll(played)
          .toStrictEqual(effects("break-begins", "work-begins"));
      });

      test("shows the current period after missed periods", async () => {
        const { returnToTabAt } = await renderTimer(FIFTY_TEN);

        await expect.element(phaseHeading("Work")).toBeVisible();

        returnToTabAt(minutesAfter(FIFTY_TEN, RESUMED_AT));

        await expect.element(phaseHeading("Work")).toBeVisible();
        await expect.element(countdown()).toHaveTextContent("45:00");
        await expect
          .element(page.getByRole("status").filter({ hasText: "Work time." }))
          .toBeInTheDocument();
      });

      test("plays no sound for missed periods on return", async () => {
        const played = listenForSounds();
        const { returnToTabAt } = await renderTimer(FIFTY_TEN);

        await expect.element(phaseHeading("Work")).toBeVisible();

        returnToTabAt(minutesAfter(FIFTY_TEN, RESUMED_AT));

        await expect.element(countdown()).toHaveTextContent("45:00");

        // Two minutes into a break the tab slept through.
        returnToTabAt(minutesAfter(FIFTY_TEN, CYCLE * 2 + WORK + 2));

        await expect.element(countdown()).toHaveTextContent("08:00");
        expect(played()).toStrictEqual([]);
      });
    });

    test("joins and refreshes an existing Timer schedule", async () => {
      const joined = await renderTimer(
        FIFTY_TEN,
        minutesAfter(FIFTY_TEN, JOINED_AT),
      );

      await expect.element(phaseHeading("Break")).toBeVisible();
      await expect.element(countdown()).toHaveTextContent("05:00");
      expect(progressShown()).toBeCloseTo((JOINED_AT - WORK) / BREAK);

      await joined.unmount();

      await renderTimer(FIFTY_TEN, minutesAfter(FIFTY_TEN, REFRESHED_AT));

      await expect.element(phaseHeading("Break")).toBeVisible();
      await expect.element(countdown()).toHaveTextContent("04:00");
    });

    describe("use_case_timer_join_global", () => {
      test("joins the global timer", async () => {
        const { returnToTabAt } = await renderSetup();
        const join = page.getByRole(...named("button", TIMER_COPY.joinGlobal));

        await expect
          .element(join)
          .toHaveAccessibleDescription(TIMER_COPY.joinGlobalHint);

        await join.click();
        returnToTabAt(minutesAfter(FIFTY_TEN, JOINED_AT));
        await page.getByRole(...named("button", TIMER_COPY.joinGlobal)).click();

        expect(pushTimerRoute.mock.calls).toStrictEqual([
          ["/timer/50/10/0"],
          ["/timer/50/10/0"],
        ]);

        await chooseOption(workSelect(), "30 minutes");
        await chooseOption(breakSelect(), "15 minutes");
        await join.click();

        expect(pushTimerRoute).toHaveBeenLastCalledWith("/timer/30/15/0");
      });
    });

    test("displays hours and accessible period information", {
      tags: ["discoverability"],
    }, async () => {
      await renderTimer({
        workMinutes: TWO_HOURS,
        breakMinutes: BREAK,
        startMs: T,
      });

      await expect.element(countdown()).toHaveTextContent("02:00:00");
      await expect.element(phaseHeading("Work")).toBeVisible();
      // The countdown is a timer, which assistive technology doesn't read out
      // as it changes; only the phase's start is announced.
      await expect.element(countdown()).not.toHaveAttribute("aria-live");
      await expect.element(countdown()).toHaveTextContent("02:00:00");
      expect(
        page.getByRole("status").filter({ hasText: "Work time." }).element(),
      ).toHaveProperty("textContent", "Work time.");
    });

    test("remembers the lengths of the last timer shown", async () => {
      const shared = { workMinutes: 25, breakMinutes: 15, startMs: T } as const;
      const shown = await renderTimer(shared);
      await shown.unmount();

      await renderSetup();

      await expect.element(workSelect()).toHaveValue("25 minutes");
      await expect.element(breakSelect()).toHaveValue("15 minutes");

      await chooseOption(workSelect(), "30 minutes");
      await chooseOption(breakSelect(), "10 minutes");
      await page.getByRole(...named("button", TIMER_COPY.start)).click();

      expect(pushTimerRoute).toHaveBeenCalledWith(SETUP_TIMER_PATH);
    });

    test.each([
      { work: "50", break: "", start: "0" },
      { work: "fifty", break: "10", start: "0" },
      { work: "0", break: "10", start: "0" },
      { work: "-50", break: "10", start: "0" },
    ])(
      "handles invalid links ($work/$break/$start)",
      { tags: ["feedback-recovery"] },
      async (params) => {
        await render(
          await TimerPage({
            params: Promise.resolve(params),
            searchParams: Promise.resolve({}),
          }),
        );

        await expect
          .element(
            page.getByRole(...named("heading", TIMER_COPY.invalidHeading)),
          )
          .toBeVisible();
        await expect
          .element(page.getByRole(...named("link", TIMER_COPY.invalidAction)))
          .toHaveAttribute("href", "/timer/setup");
        await expect.element(countdown()).not.toBeInTheDocument();
        await expect
          .element(page.getByRole(...named("region", TIMER_COPY.displayLabel)))
          .not.toBeInTheDocument();
      },
    );

    test("recovers from an incomplete Timer link", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(invalidTimerPageFixture());

      await expect
        .element(page.getByRole(...named("heading", TIMER_COPY.invalidHeading)))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("link", TIMER_COPY.invalidAction)))
        .toHaveAttribute("href", "/timer/setup");
      await expect.element(countdown()).not.toBeInTheDocument();
    });

    test.each(THEMES)(
      "centers and scales the running Timer with its page in %s",
      { tags: ["visual-pointer"] },
      async (theme) => {
        applyTheme(theme);
        await render(
          visualTimerFixture({ halfMinuteIntoWork }),
        );
        const next = page.getByText(TIMER_COPY.next("break"), { exact: true });

        await expect.element(next).toBeVisible();

        const wide = await timerPlacementAt(LAPTOP_VIEWPORT);
        const narrow = await timerPlacementAt(NARROW_TIMER_VIEWPORT);
        const short = await timerPlacementAt(SHORT_TIMER_VIEWPORT);

        expect(narrow.illustrationWidth).toBeLessThan(wide.illustrationWidth);
        expect(short.illustrationWidth).toBeLessThan(narrow.illustrationWidth);

        for (const { documentSize, main, timer, viewport } of [
          wide,
          narrow,
          short,
        ]) {
          expect(timer.left + timer.width / 2).toBeCloseTo(
            main.left + main.width / 2,
            0,
          );

          // The frame leaves more space below the content than above.
          const insetDifference = 16;

          expect(timer.top + timer.height / 2).toBeCloseTo(
            main.top + (main.height - insetDifference) / 2,
            0,
          );
          expect(timer.left).toBeGreaterThan(main.left);
          expect(timer.right).toBeLessThan(main.right);
          expect(timer.top).toBeGreaterThan(main.top);
          expect(timer.bottom).toBeLessThan(main.bottom);
          expect(documentSize.width).toBeLessThanOrEqual(viewport.width);
          expect(documentSize.height).toBeLessThanOrEqual(viewport.height);
        }
      },
    );

    test.each(PHONE_LAYOUTS)(
      "supports using the Timer on a phone and with a keyboard ($colorScheme, $width px)",
      { tags: ["visual-pointer"] },
      async ({ colorScheme, width }) => {
        await reduceMotion();
        await commands.emulateColorScheme(colorScheme);
        await setViewport({ width, height: PHONE_HEIGHT });
        await render(
          visualTimer2Fixture({ startTime }),
        );

        await expect.element(countdown()).toBeVisible();
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);

        await tabForward();

        await expect.element(workSelect()).toHaveFocus();

        await tabForward();

        await expect.element(breakSelect()).toHaveFocus();

        await tabForward();

        await expect
          .element(page.getByRole(...named("link", TIMER_COPY.signInToStart)))
          .toHaveFocus();

        await tabForward();

        await expect
          .element(page.getByRole(...named("button", TIMER_COPY.joinGlobal)))
          .toHaveFocus();

        await userEvent.keyboard("{Enter}");

        expect(pushTimerRoute).toHaveBeenCalledWith("/timer/50/10/0");
        expect(animationsOf()).toStrictEqual([]);
      },
    );
  });
});
