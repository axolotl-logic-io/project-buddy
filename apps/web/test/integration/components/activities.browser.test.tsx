// Activities editor and schedule resolve their background, muted text and dot
// outline tokens through the real theme cascade across every theme.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ACTIVITIES_COPY as COPY } from "@/shared/presentation/copy/activities.ts";
import { THEMES } from "@/shared/presentation/themes/themes.ts";
import {
  ACTIVITY,
  activityEditor2Fixture,
  activityEditorFixture,
  activitySchedule2Fixture,
  activityScheduleFixture,
  MONDAY_INDEX,
} from "../../../stories/fixtures/components/activities.fixture.tsx";
import { containing, named } from "../../support/stable/named.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";

vi.mock(import("next/navigation"), () => import("./router-test-kit.ts"));

const [MONDAY_NAME]: readonly [string, string] = COPY.weekdays[MONDAY_INDEX];

function tokenColor(token: string): string {
  const probe = document.createElement("span");
  probe.style.backgroundColor = `var(--${token})`;
  document.body.append(probe);
  const resolved = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return resolved;
}

describe("activities theme tokens", () => {
  describe.each(THEMES)("the %s theme", (theme) => {
    beforeEach(() => {
      applyTheme(theme);
    });

    test("styles activity editor inputs, choice lists and muted labels", {
      tags: ["visual-pointer"],
    }, async () => {
      const field = tokenColor("field");
      const muted = tokenColor("muted");

      const view = await render(activityEditorFixture());

      const nameInput = page.getByRole(...named("textbox", COPY.name));
      const startInput = page.getByLabelText(COPY.start);
      const endInput = page.getByLabelText(COPY.end);

      expect(getComputedStyle(nameInput.element()).backgroundColor).toBe(field);
      expect(getComputedStyle(startInput.element()).backgroundColor).toBe(
        field,
      );
      expect(getComputedStyle(endInput.element()).backgroundColor).toBe(field);

      const passageChoices = page.getByRole(
        ...named("group", COPY.wholePassages),
      );
      const passageCheckbox = passageChoices.getByRole(
        ...named("checkbox", containing("Essay draft")),
      );
      const passageList =
        passageCheckbox.element().parentElement?.parentElement;
      requireTestCondition(
        passageList !== null && passageList !== undefined,
        "The passage checklist container exists",
      );

      expect(getComputedStyle(passageList).backgroundColor).toBe(field);

      const taskChoices = page.getByRole(
        ...named("group", COPY.individualTasks),
      );
      const taskCheckbox = taskChoices.getByRole(
        ...named("checkbox", containing("Outline the next section")),
      );
      const taskList = taskCheckbox.element().parentElement?.parentElement;
      requireTestCondition(
        taskList !== null && taskList !== undefined,
        "The task checklist container exists",
      );

      expect(getComputedStyle(taskList).backgroundColor).toBe(field);

      const colorCaption = page.getByText(
        `${COPY.colors[0]}${COPY.separator}${COPY.assignedColor}`,
      );
      const linkIntro = page.getByText(COPY.linkIntro);
      const passageSubtitle = page.getByText(
        `Writing desk${COPY.separator}1 task`,
      );
      const taskSubtitle = page.getByText(
        COPY.source("Writing desk", "Essay draft"),
      );

      expect(getComputedStyle(colorCaption.element()).color).toBe(muted);
      expect(getComputedStyle(linkIntro.element()).color).toBe(muted);
      expect(getComputedStyle(passageSubtitle.element()).color).toBe(muted);
      expect(getComputedStyle(taskSubtitle.element()).color).toBe(muted);

      await view.rerender(activityEditor2Fixture());

      expect(
        getComputedStyle(page.getByText(COPY.noActivePassages).element()).color,
      ).toBe(muted);
      expect(
        getComputedStyle(page.getByText(COPY.noActiveTasks).element()).color,
      ).toBe(muted);
    });

    test("styles activity schedule cells, indicator dots and muted labels", {
      tags: ["visual-pointer"],
    }, async () => {
      const field = tokenColor("field");
      const muted = tokenColor("muted");

      const view = await render(activityScheduleFixture());

      const week = page.getByRole(...named("region", COPY.week));
      const monday = week.getByRole(
        ...named("button", containing(MONDAY_NAME)),
      );
      await week.getByRole("status").hover();

      expect(getComputedStyle(monday.element()).backgroundColor).toBe(field);

      const dot = monday.element().lastElementChild?.firstElementChild;
      requireTestCondition(
        dot !== null && dot !== undefined,
        "The scheduled day shows an activity dot",
      );

      expect(getComputedStyle(dot).outlineColor).toBe(field);

      expect(
        getComputedStyle(page.getByText(COPY.previewDay).element()).color,
      ).toBe(muted);
      expect(getComputedStyle(week.getByRole("status").element()).color).toBe(
        muted,
      );
      expect(
        getComputedStyle(page.getByText("1 activity").element()).color,
      ).toBe(muted);
      expect(
        getComputedStyle(
          page
            .getByText(
              `${ACTIVITY.start} ${COPY.dateRange} ${ACTIVITY.end}${COPY.separator}${COPY.weekdays[0][1]}, ${COPY.weekdays[MONDAY_INDEX][1]}`,
            )
            .element(),
        ).color,
      ).toBe(muted);
      expect(
        getComputedStyle(page.getByText("1 task passage + 1 task").element())
          .color,
      ).toBe(muted);

      await view.rerender(activitySchedule2Fixture());

      expect(
        getComputedStyle(page.getByText(COPY.noScheduled).element()).color,
      ).toBe(muted);
    });
  });
});
