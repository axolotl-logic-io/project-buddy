// "use_case_home_dates" in use-cases/home.md, in the browser: Home's Coming
// up shows the dates it is given in their order, each with its leaf, its
// text, how far off it is and its quest's name, which links to the quest,
// with today's dates washed and bold; or, with none, how to make a Dates
// list. Which dates come up, and in what order, is the server tests'. Today
// is the issue's Background's, Monday 30 November 2026.

import { beforeEach, describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ComingUp } from "@/components/coming-up.tsx";
import type { ComingDate } from "@/lists/date-store.ts";
import { LIST_ID } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import {
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";

const TODAY = "2026-11-30";
const THESIS = {
  id: questIdFixture("5d2a8c4e-1b7f-4e3a-9c6d-8f0b2e4a6c1d"),
  name: "Thesis",
};
const LIFE = {
  id: questIdFixture("7e4c1a9b-3d5f-4b8e-a2c6-0d9f1b3e5a7c"),
  name: "Life",
};
const DEADLINES = LIST_ID.parse("2f6b9d1e-4c8a-4e7b-b3d5-1a9c7e2f4b6d");
// The least font weight that reads as bold.
const BOLD = 600;
// A quest name with no space to break at, longer than a phone is wide.
const LONG_NAME_REPEATS = 12;

function coming(
  text: string,
  day: string,
  quest: ComingDate["quest"] = THESIS,
): ComingDate {
  return {
    id: LIST_ITEM_ID.parse(crypto.randomUUID()),
    listId: DEADLINES,
    text,
    day,
    today: TODAY,
    quest,
  };
}

const DATES: readonly ComingDate[] = [
  coming("Advisor check-in", TODAY),
  coming("Conference abstract due", "2026-12-03"),
  coming("Mom's birthday", "2026-12-12", LIFE),
  coming("Grant deadline", "2027-01-15"),
];

const timeline = page.getByRole("list", { name: DATES_COPY.home.heading });

function row(text: string): ReturnType<typeof page.getByRole> {
  return timeline.getByRole("listitem").filter({ hasText: text });
}

beforeEach(async () => {
  applyTheme("parchment");
  await setViewport(PHONE_VIEWPORT);
});

describe("use_case_home_dates", () => {
  test("Coming up shows each date in day order with its leaf, its countdown and its quest, which links to the quest", {
    tags: ["product-outcome"],
  }, async () => {
    await render(<ComingUp dates={DATES} />);
    await expect
      .element(page.getByRole("heading", { name: DATES_COPY.home.heading }))
      .toBeVisible();
    const rows = timeline
      .getByRole("listitem")
      .elements()
      .map((each) => each.querySelector(".coming-date-text")?.textContent);
    expect(rows).toEqual(DATES.map(({ text }) => text));

    await expect
      .element(row("Conference abstract due"))
      .toMatchTextContent("in 3 days · Thesis");
    await expect
      .element(row("Mom's birthday"))
      .toMatchTextContent("in 12 days · Life");
    await expect
      .element(row("Grant deadline"))
      .toMatchTextContent("in 7 weeks · Thesis");
    const leaf = row("Conference abstract due")
      .element()
      .querySelector(".date-leaf");
    expect(leaf?.getAttribute("aria-hidden")).toBe("true");
    expect([
      leaf?.querySelector(".date-leaf-month")?.textContent,
      leaf?.querySelector(".date-leaf-day")?.textContent,
    ]).toEqual(["Dec", "3"]);
    await expect
      .element(row("Mom's birthday").getByRole("link", { name: "Life" }))
      .toHaveAttribute("href", `/quests/${LIFE.id}`);
    await expect
      .element(row("Grant deadline").getByRole("link", { name: "Thesis" }))
      .toHaveAttribute("href", `/quests/${THESIS.id}`);
  });

  test("screen readers hear each date's full day before how far off it is", {
    tags: ["discoverability"],
  }, async () => {
    await render(<ComingUp dates={DATES} />);
    await expect
      .element(row("Conference abstract due"))
      .toMatchTextContent("Thursday 3 December 2026, in 3 days");
  });

  test("a date on today is washed and its text bold; later dates aren't", {
    tags: ["visual-pointer"],
  }, async () => {
    await render(<ComingUp dates={DATES} />);
    await expect.element(row("Advisor check-in")).toMatchTextContent("Today");
    const today = row("Advisor check-in").element();
    const later = row("Conference abstract due").element();
    expect(today.getAttribute("data-today")).toBe("true");
    expect(later.getAttribute("data-today")).toBe("false");
    expect(getComputedStyle(today).backgroundColor).not.toBe(
      getComputedStyle(later).backgroundColor,
    );
    function weight(each: Element): number {
      const text = each.querySelector(".coming-date-text");
      if (text === null) {
        throw new Error("The date's text is missing");
      }
      return Number(getComputedStyle(text).fontWeight);
    }
    expect(weight(today)).toBeGreaterThanOrEqual(BOLD);
    expect(weight(later)).toBeLessThan(BOLD);
  });

  test("with nothing coming up, it says how to make a Dates list", {
    tags: ["discoverability"],
  }, async () => {
    await render(<ComingUp dates={[]} />);
    await expect.element(page.getByText(DATES_COPY.home.empty)).toBeVisible();
    await expect.element(timeline).not.toBeInTheDocument();
  });

  test("at 320 px a long text and quest name wrap, with nothing to scroll sideways", {
    tags: ["visual-pointer"],
  }, async () => {
    await setViewport(NARROWEST_VIEWPORT);
    const long = "Unbroken".repeat(LONG_NAME_REPEATS);
    await render(
      <ComingUp
        dates={[
          ...DATES,
          coming(long, "2027-03-02", { id: THESIS.id, name: long }),
        ]}
      />,
    );
    await expect.element(row(long)).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      NARROWEST_VIEWPORT.width,
    );
  });
});
