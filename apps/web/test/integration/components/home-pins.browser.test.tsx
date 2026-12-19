// "use_case_home_pins": Home's pinned sections as cards, over the All
// sections table that pins and unpins them.

import { homePinsFixture, homePins2Fixture } from "../../../stories/fixtures/components/home-pins.fixture.tsx";
import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeHomePinAction } from "@/actions/home/home-pin-actions.ts";
import {
  HOME_SECTION,
  type HomePin,
  type HomeSection,
} from "@/shared/domain/home/home-pins.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import { HOME_COPY } from "@/shared/presentation/copy/home.ts";
import type { HomeSectionView } from "@/shared/presentation/home/home-section-view.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { named } from "../../support/stable/named.ts";
import { inPageFrame } from "../../../stories/fixtures/app/page-frame.fixture.tsx";

const VITALS: string = HOME_COPY.sections.vitals.name;
const FIGHT: string = HOME_COPY.sections.fight.name;
const ACTIVITIES: string = HOME_COPY.sections.activities.name;
const DAILY: string = HOME_COPY.sections.daily.name;
const WEEKLY: string = HOME_COPY.sections.weekly.name;
const COMING_UP: string = HOME_COPY.sections["coming-up"].name;

// Each section's card body names it, and it holds two of whatever it shows.
function section(id: HomeSection): HomeSectionView {
  return { body: homePins2Fixture({ id }), size: "2 things" };
}

const SECTIONS: Readonly<Record<HomeSection, HomeSectionView>> = {
  vitals: section("vitals"),
  fight: section("fight"),
  activities: section("activities"),
  daily: section("daily"),
  weekly: section("weekly"),
  monthly: section("monthly"),
  "coming-up": section("coming-up"),
};
// A row for each section, under the header row.
const TABLE_ROWS: number = HOME_SECTION.options.length + 1;

async function renderPins(pins: readonly HomePin[]): Promise<void> {
  await render(inPageFrame(homePinsFixture({ pins, SECTIONS })));
}

function pinned(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("region", HOME_COPY.pinned));
}

function allSections(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("region", HOME_COPY.all));
}

describe("use_case_home_pins", () => {
  test("starts empty and pins Vitals, Fight, and Today's activities from All sections", async () => {
    const pinVitals = holdAction(vi.mocked(changeHomePinAction));
    const pinFight = holdAction(vi.mocked(changeHomePinAction));
    const pinActivities = holdAction(vi.mocked(changeHomePinAction));
    await renderPins([]);

    await expect.element(pinned().getByText(HOME_COPY.noPins)).toBeVisible();
    await expect
      .element(pinned().getByText(HOME_COPY.sectionCount(0)))
      .toBeVisible();
    await expect
      .element(allSections().getByRole("row"))
      .toHaveLength(TABLE_ROWS);

    await allSections()
      .getByRole(...named("button", GRIMOIRE_OVERVIEW_COPY.pin(VITALS)))
      .click();

    await expect(pinVitals.called).resolves.toStrictEqual([
      { kind: "pin", id: "vitals", pinned: true },
    ]);
    await expect
      .element(
        pinned()
          .getByRole(...named("region", VITALS))
          .getByText("vitals body"),
      )
      .toBeVisible();

    await allSections()
      .getByRole(...named("button", GRIMOIRE_OVERVIEW_COPY.pin(FIGHT)))
      .click();

    await expect(pinFight.called).resolves.toStrictEqual([
      { kind: "pin", id: "fight", pinned: true },
    ]);
    await expect
      .element(
        pinned()
          .getByRole(...named("region", FIGHT))
          .getByText("fight body"),
      )
      .toBeVisible();

    await allSections()
      .getByRole(...named("button", GRIMOIRE_OVERVIEW_COPY.pin(ACTIVITIES)))
      .click();

    await expect(pinActivities.called).resolves.toStrictEqual([
      { kind: "pin", id: "activities", pinned: true },
    ]);
    await expect
      .element(
        pinned()
          .getByRole(...named("region", ACTIVITIES))
          .getByText("activities body"),
      )
      .toBeVisible();

    pinVitals.answer({ ok: true });
    pinFight.answer({ ok: true });
    pinActivities.answer({ ok: true });
  });

  test("shows pinned sections as cards and every section in All sections", async () => {
    await renderPins([
      { id: "daily", row: 0 },
      { id: "coming-up", row: 0 },
    ]);

    await expect
      .element(
        pinned()
          .getByRole(...named("region", DAILY))
          .getByText("daily body"),
      )
      .toBeVisible();
    await expect
      .element(pinned().getByText(HOME_COPY.sectionCount(2), { exact: false }))
      .toBeVisible();
    await expect
      .element(pinned().getByRole(...named("region", WEEKLY)))
      .not.toBeInTheDocument();
    await expect
      .element(allSections().getByRole("row"))
      .toHaveLength(TABLE_ROWS);
    await expect
      .element(allSections().getByText(HOME_COPY.sections.weekly.shows))
      .toBeVisible();
    await expect
      .element(
        allSections().getByRole(
          ...named("button", GRIMOIRE_OVERVIEW_COPY.unpin(COMING_UP)),
        ),
      )
      .toBeVisible();
  });

  test("pins a section at the end of Pinned before the server replies", async () => {
    const pin = holdAction(vi.mocked(changeHomePinAction));
    await renderPins([{ id: "daily", row: null }]);

    await allSections()
      .getByRole(...named("button", GRIMOIRE_OVERVIEW_COPY.pin(WEEKLY)))
      .click();

    await expect(pin.called).resolves.toStrictEqual([
      { kind: "pin", id: "weekly", pinned: true },
    ]);
    await expect
      .element(
        pinned()
          .getByRole(...named("region", WEEKLY))
          .getByText("weekly body"),
      )
      .toBeVisible();

    pin.answer({ ok: true });
  });

  test("unpins a card and moves focus to its pin in All sections", {
    tags: ["keyboard-focus"],
  }, async () => {
    const pin = holdAction(vi.mocked(changeHomePinAction));
    await renderPins([
      { id: "daily", row: 0 },
      { id: "weekly", row: 1 },
    ]);

    await pinned()
      .getByRole(...named("button", GRIMOIRE_OVERVIEW_COPY.unpin(DAILY)))
      .click();

    await expect(pin.called).resolves.toStrictEqual([
      { kind: "pin", id: "daily", pinned: false },
    ]);
    await expect
      .element(pinned().getByRole(...named("region", DAILY)))
      .not.toBeInTheDocument();
    await expect
      .element(
        allSections().getByRole(
          ...named("button", GRIMOIRE_OVERVIEW_COPY.pin(DAILY)),
        ),
      )
      .toHaveFocus();

    pin.answer({ ok: true });
  });

  test("puts Pinned back and says so when the change can't be saved", {
    tags: ["feedback-recovery"],
  }, async () => {
    vi.mocked(changeHomePinAction).mockResolvedValue({ ok: false });
    await renderPins([{ id: "daily", row: null }]);

    await allSections()
      .getByRole(...named("button", GRIMOIRE_OVERVIEW_COPY.unpin(DAILY)))
      .click();

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(HOME_COPY.pinFailed);
    await expect
      .element(pinned().getByRole(...named("region", DAILY)))
      .toBeVisible();
  });
});
