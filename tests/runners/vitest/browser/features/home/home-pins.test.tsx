import { describe, expect, test, vi } from "vitest";
import { type Locator, page } from "vitest/browser";
import { holdAction } from "#tests/runners/vitest/browser/shared/hold-action-test-kit.ts";
import { inPageFrame } from "#tests/runners/vitest/browser/shared/page-frame-test-kit.tsx";
import { renderInSite } from "#tests/runners/vitest/browser/shared/render-in-site-test-kit.tsx";
import { render } from "#tests/runners/vitest/browser/shared/render-with-text-test-kit.tsx";
import {
  PHONE_VIEWPORT,
  settled,
  setViewport,
} from "#tests/runners/vitest/browser/shared/stable/browser.ts";
import { t } from "#tests/shared/site-text.ts";
import { named } from "#tests/shared/stable/named.ts";
import { changeHomePinAction } from "@/actions/features/home/home-pin-actions.ts";
import { HomePins } from "@/client/features/home/home-pins.tsx";
import type { HomeWidgetView } from "@/client/features/home/home-widget-view.ts";
import { STREAKS_ID } from "@/client/features/streaks/streaks-id.ts";
import {
  HOME_WIDGET,
  type HomePin,
  type HomeWidget,
} from "@/domain/features/home/home-pins.ts";

const VITALS = t("home.widgets.vitals.name");
const FIGHT = t("home.widgets.fight.name");
const RECURRING = t("home.widgets.recurring.name");

const DETAIL = "2 things";

function widget(id: HomeWidget): HomeWidgetView {
  return { body: <p>{`${id} body`}</p>, detail: DETAIL };
}

const WIDGETS: Readonly<Record<HomeWidget, HomeWidgetView>> = {
  vitals: widget("vitals"),
  fight: widget("fight"),
  recurring: widget("recurring"),
  inbox: widget("inbox"),
};
const TABLE_ROWS = HOME_WIDGET.options.length + 1;

async function renderPins(pins: readonly HomePin[]): Promise<void> {
  await render(inPageFrame(<HomePins savedPins={pins} widgets={WIDGETS} />));
}

function lineCount(element: Element): number {
  const tops = new Set<number>();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text !== null; text = walker.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const { top } of range.getClientRects()) {
      tops.add(Math.round(top));
    }
  }
  return tops.size;
}

function wordCount(text: string): number {
  return text.split(" ").length;
}

function pinned(): Locator {
  return page.getByRole(...named("region", t("home.pinned")));
}

function allWidgets(): Locator {
  return page.getByRole(...named("region", t("home.all")));
}

describe("the pinned widgets on Home", () => {
  test("starts empty and pins Vitals, Fight, and Recurring tasks from All widgets", async () => {
    const pinVitals = holdAction(vi.mocked(changeHomePinAction));
    const pinFight = holdAction(vi.mocked(changeHomePinAction));
    const pinRecurring = holdAction(vi.mocked(changeHomePinAction));
    await renderPins([]);

    await expect
      .element(
        pinned().getByText(
          t("home.noPins", {
            button: t("grimoireOverview.pinAction"),
            list: t("home.all"),
          }),
        ),
      )
      .toBeVisible();
    await expect
      .element(allWidgets().getByRole("row"))
      .toHaveLength(TABLE_ROWS);

    await allWidgets()
      .getByRole(
        ...named("button", t("grimoireOverview.pin", { name: VITALS })),
      )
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

    await allWidgets()
      .getByRole(...named("button", t("grimoireOverview.pin", { name: FIGHT })))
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

    await allWidgets()
      .getByRole(
        ...named("button", t("grimoireOverview.pin", { name: RECURRING })),
      )
      .click();

    await expect(pinRecurring.called).resolves.toStrictEqual([
      { kind: "pin", id: "recurring", pinned: true },
    ]);
    await expect
      .element(
        pinned()
          .getByRole(...named("region", RECURRING))
          .getByText("recurring body"),
      )
      .toBeVisible();

    pinVitals.answer({ kind: "saved" });
    pinFight.answer({ kind: "saved" });
    pinRecurring.answer({ kind: "saved" });
  });

  test("a widget's title in All widgets opens the widget in a dialog", async () => {
    await renderPins([]);
    const title = allWidgets().getByRole(...named("button", VITALS));
    const dialog = page.getByRole(...named("dialog", VITALS));
    await title.click();

    await expect.element(dialog.getByText("vitals body")).toBeVisible();

    await dialog.getByRole(...named("button", t("pinTable.close"))).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(title).toHaveFocus();
  });

  test("a link to Recurring tasks opens its card, or its row until it is pinned", async () => {
    const anchor = `id="${STREAKS_ID}"`;
    const { rerender } = await render(
      inPageFrame(<HomePins savedPins={[]} widgets={WIDGETS} />),
    );

    await expect
      .element(allWidgets().getByRole("row").filter({ hasText: RECURRING }))
      .toContainHTML(anchor);

    await rerender(
      inPageFrame(
        <HomePins
          savedPins={[
            { id: "vitals", row: null },
            { id: "recurring", row: null },
          ]}
          widgets={WIDGETS}
        />,
      ),
    );

    await expect
      .element(pinned().getByRole(...named("region", RECURRING)))
      .toContainHTML(anchor);
  });

  test("a pin that can't be saved says so and what to do next", async () => {
    vi.mocked(changeHomePinAction).mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );
    await renderInSite(
      inPageFrame(<HomePins savedPins={[]} widgets={WIDGETS} />),
    );

    await allWidgets()
      .getByRole(
        ...named("button", t("grimoireOverview.pin", { name: VITALS })),
      )
      .click();

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(t("home.pinFailed"));
    await expect
      .element(
        pinned().getByText(
          t("home.noPins", {
            button: t("grimoireOverview.pinAction"),
            list: t("home.all"),
          }),
        ),
      )
      .toBeVisible();
  });

  test("wraps a card's name and detail between words on a phone", async () => {
    await setViewport(PHONE_VIEWPORT);
    await renderPins([{ id: "recurring", row: null }]);
    const card = pinned().getByRole(...named("region", RECURRING));
    const name = await card
      .getByRole(...named("heading", RECURRING))
      .findElement();
    const detail = await card.getByText(DETAIL).findElement();
    await settled();

    expect(lineCount(name)).toBeLessThanOrEqual(wordCount(RECURRING));
    expect(lineCount(detail)).toBeLessThanOrEqual(wordCount(DETAIL));
  });
});
