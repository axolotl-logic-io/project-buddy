import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PageHeader } from "@/components/page-header.tsx";
import { HeaderTimer } from "@/components/timer/header-timer.tsx";
import { TimerSetup } from "@/components/timer/timer-setup.tsx";
import { TrailBand } from "@/components/trail-band.tsx";
import { noteSavedWords } from "@/essays/saved-words.ts";
import { USER_ID } from "@/ids.ts";
import { readSprintWordsAction } from "@/timer/sprint-action.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { boxOfNow } from "../../../support/stable/browser.ts";
import { containing, named } from "../../../support/stable/named.ts";
import { pushTimerRoute } from "../../../support/timer/timer-router.ts";

vi.mock(
  import("next/navigation"),
  () => import("../../../support/timer/timer-router.ts"),
);

const SCHEDULE = { workMinutes: 50, breakMinutes: 10, startMs: 0 };
const START = Date.parse("2026-11-15T09:00:00Z");
const BREAK_START = Date.parse("2026-11-15T09:50:00Z");
const REMAINING_DAY_MS = 54_000_000;
const SECOND_MS = 1000;
const CONTENT = "Home content";
const FIRST_COUNTDOWN = /Work · 50:00/u;
const BREAK_COUNTDOWN = /Break · 10:00/u;
const ONE_SECOND_INTO_BREAK = /09:59/u;
const CUT_WORDS = /−12 words/u;
const WORDS = /words/u;
const PHONE = { width: 320, height: 568 };

describe("header timer", () => {
  test("use_case_timer_header", { tags: ["product-outcome"] }, async () => {
    const account = USER_ID.parse(crypto.randomUUID());
    const readWords = vi.mocked(readSprintWordsAction);
    readWords.mockResolvedValue(undefined);
    let now = START;
    function clock(): number {
      return now;
    }
    await page.viewport(PHONE.width, PHONE.height);
    const setup = await render(<TimerSetup account={account} clock={clock} />);
    await page.getByRole(...named("button", TIMER_COPY.joinGlobal)).click();

    expect(pushTimerRoute).toHaveBeenCalledWith("/timer/50/10/0");

    await setup.unmount();

    const home = await render(
      <>
        <PageHeader
          trail={<TrailBand items={[{ label: "Home" }]} />}
          timer={<HeaderTimer account={account} clock={clock} />}
        />
        <main>{CONTENT}</main>
      </>,
    );
    const chip = page.getByRole(
      ...named("link", containing(TIMER_COPY.headerLabel)),
    );

    await expect.element(chip).toMatchTextContent(FIRST_COUNTDOWN);
    await expect.element(chip).toHaveAttribute("href", "/timer/50/10/0");
    await expect.element(chip).not.toMatchTextContent(WORDS);

    readWords.mockResolvedValue({
      timeZone: "UTC",
      msUntilNextDay: REMAINING_DAY_MS,
      sprints: [
        { schedule: SCHEDULE, startMs: START, words: -12, writtenToday: true },
      ],
    });
    noteSavedWords();

    await expect.element(chip).toMatchTextContent(CUT_WORDS);

    const body = page.getByRole("main").element();
    const { top } = boxOfNow(body);

    now = BREAK_START;
    document.dispatchEvent(new Event("visibilitychange"));

    await expect.element(chip).toMatchTextContent(BREAK_COUNTDOWN);
    await expect.element(chip).toMatchTextContent(CUT_WORDS);

    const status = page
      .getByRole("status")
      .filter({ hasText: TIMER_COPY.phaseStarted("break") });

    await expect.element(status).toBeInTheDocument();

    now += SECOND_MS;
    document.dispatchEvent(new Event("visibilitychange"));

    await expect.element(chip).toMatchTextContent(ONE_SECOND_INTO_BREAK);
    await expect
      .element(status)
      .toHaveTextContent(TIMER_COPY.phaseStarted("break"));
    expect(boxOfNow(body).top).toBe(top);
    expect(document.documentElement.scrollWidth).toBe(PHONE.width);

    const controls = await render(
      <TimerSetup account={account} clock={clock} />,
    );

    await expect.element(chip).not.toBeInTheDocument();

    await controls.unmount();
    await home.unmount();
  });
});
