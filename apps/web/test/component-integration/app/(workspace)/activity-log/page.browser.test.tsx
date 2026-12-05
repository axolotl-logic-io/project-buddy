// "use_case_activity_log" in use-cases/health.md: the Activity Log shows
// the user's health as a meter, then a table for each day, newest first,
// from where they started it to where they ended it, with a row for each
// event and for the damage each midnight did, today's damage still at
// stake, the circles they reached and items added to one list in one row.
// Its filters narrow the rows to what changed health or experience.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import ActivityLogLayout from "@/app/(stream)/(site)/(workspace)/activity-log/layout.tsx";
import ActivityLogPage from "@/app/(stream)/(site)/(workspace)/activity-log/page.tsx";
import { periodName } from "@/components/calendar-days.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { named } from "../../../../support/stable/named.ts";
import {
  SIGNED_IN_USER,
  signInAs,
} from "../../../auth/current-user-test-kit.ts";

vi.mock(
  import("@/auth/current-user.ts"),
  () => import("../../../auth/current-user-test-kit.ts"),
);
vi.mock(
  import("@/experience/experience-store.ts"),
  () => import("../../../experience/experience-store-test-kit.ts"),
);
vi.mock(
  import("@/health/health-store.ts"),
  () => import("../../../health/health-store-test-kit.ts"),
);

// The tables by their days' headings: today, Saturday 28 November, and the
// two days before it.
const TODAY = /^Today/u;
const FRIDAY = /^Friday/u;
const THURSDAY = /^Thursday/u;

async function renderLog(show?: string): Promise<void> {
  let searchParams: Record<string, string> = {};
  if (show !== undefined) {
    searchParams = { show };
  }
  await render(
    ActivityLogLayout({
      children: await ActivityLogPage({
        params: Promise.resolve({}),
        searchParams: Promise.resolve(searchParams),
      }),
    }),
  );
}

function day(name: RegExp): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("table", name));
}

function row(
  table: ReturnType<typeof page.getByRole>,
  text: string,
): ReturnType<typeof page.getByRole> {
  return table.getByRole("row").filter({ hasText: text });
}

describe("Activity Log", () => {
  beforeEach(() => {
    signInAs(SIGNED_IN_USER);
  });

  describe("use_case_activity_log", () => {
    test("each day's table runs from where the day started to where it ended, with every event and the damage at midnight", {
      tags: ["product-outcome"],
    }, async () => {
      await renderLog();

      await expect
        .element(page.getByRole(...named("meter", HEALTH_COPY.health)))
        .toHaveAttribute("value", "85");

      const today = day(TODAY);

      await expect
        .element(row(today, ACTIVITY_LOG_COPY.startedDay))
        .toMatchTextContent("8375");
      await expect
        .element(row(today, "Brush teeth"))
        .toMatchTextContent(ACTIVITY_LOG_COPY.onTime);
      await expect
        .element(row(today, ACTIVITY_LOG_COPY.tonight))
        .toMatchTextContent("Floss, Take vitamins, Stretch not done yet");
      await expect
        .element(row(today, ACTIVITY_LOG_COPY.now))
        .toMatchTextContent("8578");

      const friday = day(FRIDAY);

      await expect
        .element(row(friday, ACTIVITY_LOG_COPY.midnight))
        .toMatchTextContent("Floss, Take vitamins, Stretch");
      await expect
        .element(row(friday, ACTIVITY_LOG_COPY.midnight))
        .toMatchTextContent("−9");
      await expect
        .element(row(friday, "Vocabulary"))
        .toMatchTextContent(ACTIVITY_LOG_COPY.added(2));
      await expect
        .element(row(friday, "Vocabulary"))
        .toMatchTextContent("la cosecha, el huerto");
      // Journal, checked off this morning for Friday, counts on Friday and
      // reaches the new circle there.
      await expect
        .element(row(friday, "Journal"))
        .toMatchTextContent(
          ACTIVITY_LOG_COPY.madeOn(periodName("daily", "2026-11-28")),
        );
      await expect
        .element(row(friday, ACTIVITY_LOG_COPY.reached))
        .toMatchTextContent(`${ACTIVITY_LOG_COPY.reached}circle 6`);
      await expect
        .element(row(today, "Journal"))
        .toMatchTextContent(ACTIVITY_LOG_COPY.healedBy);
      await expect
        .element(row(friday, ACTIVITY_LOG_COPY.endedDay))
        .toMatchTextContent("8375");
      await expect.element(day(THURSDAY)).toBeVisible();
    });

    test("the Health filter keeps only the rows that changed health", {
      tags: ["product-outcome"],
    }, async () => {
      await renderLog("health");

      await expect
        .element(
          page
            .getByRole(...named("navigation", ACTIVITY_LOG_COPY.filterLabel))
            .getByRole(...named("link", ACTIVITY_LOG_COPY.filters.health)),
        )
        .toHaveAttribute("aria-current", "page");

      const friday = day(FRIDAY);

      await expect.element(row(friday, "Brush teeth")).toBeVisible();
      await expect
        .element(row(friday, ACTIVITY_LOG_COPY.midnight))
        .toBeVisible();
      await expect.element(row(friday, "Vocabulary")).not.toBeInTheDocument();
      await expect
        .element(row(friday, "Plan the allotment"))
        .not.toBeInTheDocument();
      await expect
        .element(row(friday, ACTIVITY_LOG_COPY.reached))
        .not.toBeInTheDocument();
    });

    test("the Experience filter leaves out the damage and the days without experience", {
      tags: ["product-outcome"],
    }, async () => {
      await renderLog("experience");

      await expect.element(day(FRIDAY)).toBeVisible();
      await expect
        .element(row(day(FRIDAY), ACTIVITY_LOG_COPY.midnight))
        .not.toBeInTheDocument();
      // Thursday's only row is its midnight's damage.
      await expect.element(day(THURSDAY)).not.toBeInTheDocument();
    });
  });
});
