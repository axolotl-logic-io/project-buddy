import { chooseOption } from "../../../support/stable/combobox.browser.ts";
// The Timer's setup and a running timer, in Chromium, WebKit and Firefox,
// with a clock the test sets. The presence action is mocked; the server test
// (timer-presence.server.test.ts) checks what it counts.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { reportTimerPresenceAction } from "@/timer/presence-action.ts";
import type { TimerSchedule } from "@/timer/schedule.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { timerPreferences } from "../../../support/parts/timer-preferences/browser.ts";
import { named } from "../../../support/stable/named.ts";
import { pushTimerRoute } from "../../../support/timer/timer-router.ts";
import {
  countdown,
  minutesAfter,
  phaseHeading,
  progressShown,
  renderSetup,
  renderTimer,
  T,
} from "../../../support/timer/timer-test-kit.tsx";

vi.mock(
  import("next/navigation"),
  () => import("../../../support/timer/timer-router.ts"),
);

// Minutes into a phase, for a timer seen partway through it.
const PARTWAY = 5;
const WORK = 50;
const BREAK = 10;

const FIFTY_TEN: TimerSchedule = {
  workMinutes: WORK,
  breakMinutes: BREAK,
  startMs: T,
};

function workSelect(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("combobox", TIMER_COPY.workLabel));
}

function breakSelect(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("combobox", TIMER_COPY.breakLabel));
}

describe("Timer", () => {
  beforeEach(() => {
    sessionStorage.clear();
    pushTimerRoute.mockReset();
    vi.mocked(reportTimerPresenceAction).mockResolvedValue({
      kind: "count",
      others: 0,
    });
  });

  describe("use_case_timer_start", () => {
    test("opens a new schedule on Start with the chosen durations and begins with work immediately", async () => {
      await renderSetup();

      await expect.element(workSelect()).toHaveValue("50 minutes");
      await expect.element(breakSelect()).toHaveValue("10 minutes");

      await chooseOption(workSelect(), "25 minutes");
      await chooseOption(breakSelect(), "15 minutes");
      await page.getByRole(...named("button", TIMER_COPY.start)).click();

      expect(pushTimerRoute).toHaveBeenCalledWith(`/timer/25/15/${T}`);
    });

    test("a new timer shows work with its whole length left and an empty ring", async () => {
      await renderTimer({ workMinutes: 25, breakMinutes: 15, startMs: T });

      await expect.element(phaseHeading("Work")).toBeVisible();
      await expect.element(countdown()).toHaveTextContent("25:00");
      expect(progressShown()).toBe(0);
      await expect
        .element(page.getByRole("status").filter({ hasText: "Work time." }))
        .toBeInTheDocument();
    });

    test("searches presets and starts with typed work and break lengths", async () => {
      await renderSetup();
      const start = page.getByRole(...named("button", TIMER_COPY.start));

      await workSelect().click();
      await workSelect().fill("2");

      await expect
        .element(page.getByRole(...named("option", "25 minutes")))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("option", "50 minutes")))
        .not.toBeInTheDocument();

      await workSelect().fill("52");

      await expect
        .element(page.getByRole(...named("option", "52 minutes")))
        .toBeVisible();

      await page.getByLabelText(TIMER_COPY.breakLabel).click();
      await breakSelect().fill("2.5");
      await userEvent.keyboard("{Escape}");

      await expect.element(start).toBeDisabled();
      await expect
        .element(page.getByRole(...named("button", TIMER_COPY.joinGlobal)))
        .toBeDisabled();

      await breakSelect().fill("07");

      await expect
        .element(page.getByRole(...named("option", "7 minutes")))
        .toBeVisible();

      await userEvent.keyboard("{Tab}");
      await start.click();

      expect(pushTimerRoute).toHaveBeenCalledWith(`/timer/52/7/${T}`);
    });
  });

  describe("use_case_timer_join_link", () => {
    test("a link to a schedule that hasn't started shows why, and the way to setup", {
      tags: ["feedback-recovery"],
    }, async () => {
      await renderTimer(FIFTY_TEN, minutesAfter(FIFTY_TEN, -PARTWAY));

      await expect
        .element(page.getByRole(...named("heading", TIMER_COPY.invalidHeading)))
        .toBeVisible();
      await expect.element(countdown()).not.toBeInTheDocument();
      await expect
        .element(page.getByRole(...named("link", TIMER_COPY.invalidAction)))
        .toHaveAttribute("href", "/timer");
    });
  });

  describe("use_case_timer_see_others", () => {
    test("the timer shows how many others follow its schedule", {
      tags: ["discoverability"],
    }, async () => {
      vi.mocked(reportTimerPresenceAction).mockResolvedValue({
        kind: "count",
        others: 2,
      });
      await renderTimer(FIFTY_TEN);

      await expect.element(page.getByText("2 others here")).toBeVisible();

      await timerPreferences.open();

      await expect
        .element(page.getByRole(...named("button", TIMER_COPY.copyLink)))
        .toBeVisible();
      expect(reportTimerPresenceAction).toHaveBeenCalledWith(FIFTY_TEN);
    });

    test("a signed-out visitor runs the timer and copies its link, but neither reports nor sees the count", async () => {
      vi.mocked(reportTimerPresenceAction).mockClear().mockResolvedValue({
        kind: "count",
        others: 2,
      });
      await renderTimer(FIFTY_TEN, minutesAfter(FIFTY_TEN, PARTWAY), {
        signedIn: false,
      });

      await expect.element(countdown()).toHaveTextContent("45:00");

      await timerPreferences.open();

      await expect
        .element(page.getByRole(...named("button", TIMER_COPY.copyLink)))
        .toBeVisible();
      await expect
        .element(page.getByText(TIMER_COPY.others(2)))
        .not.toBeInTheDocument();
      expect(reportTimerPresenceAction).not.toHaveBeenCalled();
    });
  });

  // The trail's Timer link back to setup is checked in
  // header-breadcrumbs.test.ts.
  describe("use_case_timer_return_to_setup", () => {
    test("setup offers the durations of the timer this tab last showed", {
      tags: ["discoverability"],
    }, async () => {
      const shown = await renderTimer({
        workMinutes: 25,
        breakMinutes: 15,
        startMs: T,
      });

      await expect.element(countdown()).toBeVisible();

      await shown.unmount();

      await renderSetup();

      await expect.element(workSelect()).toHaveValue("25 minutes");
      await expect.element(breakSelect()).toHaveValue("15 minutes");
    });
  });
});
