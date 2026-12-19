// "use_case_home_streaks": Home's tables of streaks, one for each cadence,
// checked off in place in any of the last seven periods, before a task was
// added too.

import { streakTableFixture, streakTable2Fixture, streakTable3Fixture } from "../../../stories/fixtures/components/streak-table.fixture.tsx";
import type { JSX } from "react";
import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeSpellAction } from "@/actions/passages/spell-actions.ts";
import { markTaskPeriodAction } from "@/actions/streaks/streak-actions.ts";
import type { StreakGrimoire } from "@/shared/contracts/streaks/streak-grimoire.ts";
import { CADENCES } from "@/shared/domain/streaks/streaks.ts";
import { CADENCE_COPY } from "@/shared/presentation/copy/cadence.ts";
import { HOME_COPY } from "@/shared/presentation/copy/home.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import {
  SKETCH,
  STREAK_GRIMOIRE,
  STREAK_PASSAGE_ID,
  STRETCH,
} from "../../../stories/fixtures/components/streak-grimoire.fixture.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { grimoireIdFixture } from "../../support/id-fixtures.ts";
import { containing, named } from "../../support/stable/named.ts";




const STREAK_UNIT = /[a-z]+/u;

const CALL = "Call grandma";
const REVIEW = "Review the budget";

// The quest with a weekly and a monthly task in place of its daily ones.
// Its today is Tuesday 24 November, in the week from Sunday the 22nd.
const LONGER_GRIMOIRE: StreakGrimoire = {
  quest: {
    id: grimoireIdFixture("9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d"),
    name: "Family",
  },
  history: {
    ...STREAK_GRIMOIRE.history,
    checkOffs: [
      { number: 3, dates: ["2026-11-12", "2026-11-20"] },
      { number: 4, dates: ["2026-10-31"] },
    ],
  },
  tasks: [
    {
      number: 3,
      text: CALL,
      cadence: "weekly",
      done: false,
      createdAt: new Date("2026-10-01T09:00:00Z"),
    },
    {
      number: 4,
      text: REVIEW,
      cadence: "monthly",
      done: true,
      createdAt: new Date("2026-09-15T09:00:00Z"),
    },
  ],
};

// Home's three streak tables, one for each cadence.
function everyCadence(quests: readonly StreakGrimoire[]): JSX.Element {
  return (
    streakTable3Fixture({ quests })
  );
}

function addDaily(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("button", HOME_COPY.addTask("daily")));
}

function taskField(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("textbox", HOME_COPY.taskField));
}

describe("use_case_home_add_recurring_task", () => {
  test("canceling discards the draft and restores focus to Add", {
    tags: ["keyboard-focus"],
  }, async () => {
    await render(
      streakTableFixture(),
    );
    await addDaily().click();
    await taskField().fill(CALL);
    const dialog = page.getByRole(
      ...named("dialog", HOME_COPY.addTask("daily")),
    );
    await dialog.getByRole(...named("button", HOME_COPY.cancel)).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(addDaily()).toHaveFocus();

    await addDaily().click();

    await expect.element(taskField()).toHaveValue("");
  });

  test("choosing One-off saves the task without a repeating cadence", async () => {
    vi.mocked(changeSpellAction).mockResolvedValue({ kind: "saved" });
    await render(
      streakTableFixture(),
    );
    await addDaily().click();
    const dialog = page.getByRole(
      ...named("dialog", HOME_COPY.addTask("daily")),
    );
    await dialog
      .getByRole(
        ...named("button", CADENCE_COPY.menu(CADENCE_COPY.choice("daily"))),
      )
      .click();
    await page
      .getByRole(...named("menuitemradio", CADENCE_COPY.choice(undefined)))
      .click();
    await taskField().fill(CALL);
    await dialog.getByRole(...named("button", HOME_COPY.add)).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(changeSpellAction).toHaveBeenLastCalledWith({
      questId: STREAK_GRIMOIRE.quest.id,
      listId: STREAK_PASSAGE_ID,
      change: { kind: "add", text: CALL, cadence: undefined },
    });
  });

  test("a refused add keeps the draft and announces the problem", {
    tags: ["feedback-recovery"],
  }, async () => {
    vi.mocked(changeSpellAction).mockResolvedValue({
      kind: "problem",
      text: PASSAGES_COPY.changeProblems.missing,
    });
    await render(
      streakTableFixture(),
    );
    await addDaily().click();
    await taskField().fill(CALL);
    await page.getByRole(...named("button", HOME_COPY.add)).click();

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(PASSAGES_COPY.changeProblems.missing);
    await expect.element(taskField()).toHaveValue(CALL);
    await expect.element(taskField()).toHaveFocus();
  });
});

function square(
  task: string,
  period: string,
): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("button", HOME_COPY.square(task, period)));
}

describe("use_case_home_streaks", () => {
  test("a checked-off square leaves the rest of its touch target clear", {
    tags: ["visual-pointer"],
  }, async () => {
    await render(
      streakTable2Fixture(),
    );

    const checked = square(STRETCH, "Tue 24 Nov");

    await expect.element(checked).toHaveAttribute("aria-pressed", "true");

    const background = getComputedStyle(checked.element());

    expect(background.backgroundColor).toBe("rgba(0, 0, 0, 0)");

    await checked.hover();

    expect(background.backgroundColor).toBe("rgba(0, 0, 0, 0)");
  });

  test("the table links each quest and shows each task's week and streak", {
    tags: ["discoverability"],
  }, async () => {
    await render(
      streakTable2Fixture(),
    );

    const table = page.getByRole(
      ...named("table", CADENCE_COPY.words("daily").heading),
    );

    await expect.element(table).toBeVisible();
    // A cadence without a recurring task has no table.
    await expect
      .element(
        page.getByRole(...named("table", CADENCE_COPY.words("weekly").heading)),
      )
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole(...named("link", STREAK_GRIMOIRE.quest.name)))
      .toHaveAttribute("href", `/grimoires/${STREAK_GRIMOIRE.quest.id}`);
    await expect
      .element(page.getByRole(...named("rowheader", STRETCH)))
      .toBeVisible();
    await expect
      .element(square(STRETCH, "Tue 24 Nov"))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(square(SKETCH, "Mon 23 Nov"))
      .toHaveAttribute("aria-pressed", "false");
    await expect
      .element(square(SKETCH, "Tue 24 Nov"))
      .toHaveAccessibleName(`${SKETCH}, Tue 24 Nov`);
    await expect
      .element(square(STRETCH, "Tue 24 Nov"))
      .toHaveAccessibleName(`${STRETCH}, Tue 24 Nov`);
    await expect
      .element(square(STRETCH, "Fri 20 Nov"))
      .toHaveAttribute("aria-pressed", "false");
    // Sketch was added on Thursday the 19th, and Wednesday can still be
    // checked off.
    await expect
      .element(square(SKETCH, "Wed 18 Nov"))
      .toHaveAttribute("aria-pressed", "false");

    const stretchRow = page.getByRole(...named("row", containing(STRETCH)));

    await expect
      .element(stretchRow.getByRole(...named("cell", "4 days")))
      .toHaveTextContent("4days");
  });

  test.each([
    ["Tue 24 Nov", "Mon 23 Nov", "2026-11-24", "1day"],
    ["Mon 23 Nov", "Tue 24 Nov", "2026-11-23", "2days"],
  ] as const)(
    "checking off %s changes only that period and updates the streak",
    async (period, other, date, streak) => {
      const saved = holdAction(vi.mocked(markTaskPeriodAction));
      await render(
        streakTable2Fixture(),
      );

      await square(SKETCH, period).click();

      await expect(saved.called).resolves.toStrictEqual([
        { questId: STREAK_GRIMOIRE.quest.id, date, number: 2, done: true },
      ]);

      await expect
        .element(square(SKETCH, period))
        .toHaveAttribute("aria-pressed", "true");
      await expect
        .element(square(SKETCH, other))
        .toHaveAttribute("aria-pressed", "false");
      await expect
        .element(
          page
            .getByRole(...named("row", containing(SKETCH)))
            .getByRole(...named("cell", streak.replace(STREAK_UNIT, " $&"))),
        )
        .toHaveTextContent(streak);

      saved.answer({ kind: "saved" });

      await expect
        .element(square(SKETCH, period))
        .toHaveAttribute("aria-pressed", "false");
    },
  );

  test("a day that can't be changed says so", {
    tags: ["discoverability"],
  }, async () => {
    vi.mocked(markTaskPeriodAction).mockResolvedValue({
      kind: "problem",
      text: HOME_COPY.markUnavailable,
    });
    await render(
      streakTable2Fixture(),
    );

    await square(STRETCH, "Wed 18 Nov").click();

    await expect
      .element(page.getByText(HOME_COPY.markUnavailable))
      .toBeVisible();
  });

  test("weekly and monthly tasks have their own tables, by week and by month", {
    tags: ["discoverability"],
  }, async () => {
    const mark = holdAction(vi.mocked(markTaskPeriodAction));
    await render(everyCadence([STREAK_GRIMOIRE, LONGER_GRIMOIRE]));

    const tables = page.getByRole("table");

    await expect.element(tables).toHaveLength(CADENCES.length);

    await Promise.all(
      [
        CADENCE_COPY.words("daily").heading,
        CADENCE_COPY.words("weekly").heading,
        CADENCE_COPY.words("monthly").heading,
      ].map(async (name) => {
        await expect
          .element(page.getByRole(...named("table", name)))
          .toBeVisible();
      }),
    );

    const weeks = page.getByRole(
      ...named("table", CADENCE_COPY.words("weekly").heading),
    );

    await expect
      .element(weeks.getByRole(...named("columnheader", "Sun 22 Nov")))
      .toBeVisible();
    await expect
      .element(weeks.getByRole(...named("link", LONGER_GRIMOIRE.quest.name)))
      .toHaveAttribute("href", `/grimoires/${LONGER_GRIMOIRE.quest.id}`);

    const call = page.getByRole(...named("row", containing(CALL)));

    await expect
      .element(call.getByRole(...named("cell", "2 weeks")))
      .toHaveTextContent("2weeks");
    await expect
      .element(square(CALL, "week of Sun 15 Nov"))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(square(CALL, "week of Sun 22 Nov"))
      .toHaveAttribute("aria-pressed", "false");
    // Added on 15 September, and August, before it, can still be checked
    // off.
    await expect
      .element(square(REVIEW, "October 2026"))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(square(REVIEW, "August 2026"))
      .toHaveAttribute("aria-pressed", "false");

    const review = page.getByRole(...named("row", containing(REVIEW)));

    await expect
      .element(review.getByRole(...named("cell", "2 months")))
      .toHaveTextContent("2months");

    await square(CALL, "week of Sun 8 Nov").click();

    await expect(mark.called).resolves.toStrictEqual([
      {
        questId: LONGER_GRIMOIRE.quest.id,
        date: "2026-11-08",
        number: 3,
        done: false,
      },
    ]);
    expect(markTaskPeriodAction).toHaveBeenCalledTimes(1);
    expect(changeSpellAction).not.toHaveBeenCalled();

    mark.answer({ kind: "saved" });
  });

  test("without a recurring task there is nothing to count yet", async () => {
    expect.hasAssertions();

    await render(everyCadence([]));

    await Promise.all(
      CADENCES.map(async (cadence) => {
        await expect
          .element(page.getByText(HOME_COPY.noTasks(cadence)))
          .toBeVisible();
        await expect
          .element(
            page.getByRole(...named("button", HOME_COPY.addTask(cadence))),
          )
          .not.toBeInTheDocument();
      }),
    );

    await expect.element(page.getByRole("table")).not.toBeInTheDocument();
  });
});
