import { DRAFT_ITEM, FOLDER_TAB, SELECTED_ROW, HIGHLIGHTED_ROW, touchActionsFixture, panelRowsFixture } from "../../../../stories/fixtures/components/ui/button.touch.fixture.tsx";
import { afterEach, describe, expect, test } from "vitest";
import { type Locator, page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ESSAY_COPY } from "@/shared/presentation/copy/essay.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { SETTINGS_COPY } from "@/shared/presentation/copy/settings.ts";
import { ZOTERO_COPY } from "@/shared/presentation/copy/zotero.ts";
import { DEFAULT_THEME } from "@/shared/presentation/themes/themes.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";
import { reduceMotion } from "../../../support/stable/browser.ts";
import { named } from "../../../support/stable/named.ts";

interface HoverSnapshot {
  readonly backgroundColor: string;
  readonly borderColor: string;
  readonly boxShadow: string;
  readonly color: string;
  readonly filter: string;
  readonly textDecorationLine: string;
  readonly textDecorationThickness: string;
  readonly transform: string;
  readonly translate: string;
}

interface HoverTransition {
  readonly before: HoverSnapshot;
  readonly after: HoverSnapshot;
}

function hoverSnapshot(element: Element): HoverSnapshot {
  const style = getComputedStyle(element);
  return {
    backgroundColor: style.backgroundColor,
    borderColor: style.borderColor,
    boxShadow: style.boxShadow,
    color: style.color,
    filter: style.filter,
    textDecorationLine: style.textDecorationLine,
    textDecorationThickness: style.textDecorationThickness,
    transform: style.transform,
    translate: style.translate,
  };
}

async function measureHover(control: Locator): Promise<HoverTransition> {
  const before = hoverSnapshot(control.element());
  await control.hover();
  return { before, after: hoverSnapshot(control.element()) };
}






describe("buttons on touch", () => {
  afterEach(async () => {
    await reduceMotion(false);
  });

  test("hovering button, row, item, link, and tab controls does not apply sticky hover styles", {
    tags: ["visual-pointer"],
  }, async () => {
    applyTheme(DEFAULT_THEME);
    await reduceMotion();
    await render(
      touchActionsFixture(),
    );

    const primary = await measureHover(
      page.getByRole(...named("button", ESSAY_COPY.save)),
    );

    expect(primary.after).toStrictEqual(primary.before);

    const danger = await measureHover(
      page.getByRole(...named("button", ESSAY_COPY.notes.delete)),
    );

    expect(danger.after).toStrictEqual(danger.before);

    const secondary = await measureHover(
      page.getByRole(...named("button", ESSAY_COPY.cancel)),
    );

    expect(secondary.after).toStrictEqual(secondary.before);

    const chip = await measureHover(
      page.getByRole(...named("button", GRIMOIRE_OVERVIEW_COPY.pinned.title)),
    );

    expect(chip.after).toStrictEqual(chip.before);

    const icon = await measureHover(
      page.getByRole(...named("button", SETTINGS_COPY.heading)),
    );

    expect(icon.after).toStrictEqual(icon.before);

    const dangerIcon = await measureHover(
      page.getByRole(...named("button", ESSAY_COPY.remove)),
    );

    expect(dangerIcon.after).toStrictEqual(dangerIcon.before);

    const row = await measureHover(
      page.getByRole(...named("button", ESSAY_COPY.rename)),
    );

    expect(row.after).toStrictEqual(row.before);

    const item = await measureHover(
      page.getByRole(...named("button", DRAFT_ITEM)),
    );

    expect(item.after).toStrictEqual(item.before);

    const link = await measureHover(
      page.getByRole(
        ...named("button", GRIMOIRE_OVERVIEW_COPY.newPassage.details),
      ),
    );

    expect(link.after).toStrictEqual(link.before);

    const dangerLink = await measureHover(
      page.getByRole(
        ...named("button", ZOTERO_COPY.settings.discardConfirm.confirm),
      ),
    );

    expect(dangerLink.after).toStrictEqual(dangerLink.before);

    const back = await measureHover(
      page.getByRole(...named("link", GRIMOIRE_OVERVIEW_COPY.newPassage.back)),
    );

    expect(back.after).toStrictEqual(back.before);

    const segmentedTab = await measureHover(
      page.getByRole(...named("tab", ZOTERO_COPY.notes.heading)),
    );

    expect(segmentedTab.after).toStrictEqual(segmentedTab.before);

    const folderTab = await measureHover(
      page.getByRole(...named("tab", FOLDER_TAB)),
    );

    expect(folderTab.after).toStrictEqual(folderTab.before);
  });

  test("a checked or highlighted row still shows its active background on touch", {
    tags: ["visual-pointer"],
  }, async () => {
    applyTheme(DEFAULT_THEME);
    await reduceMotion();
    await render(
      panelRowsFixture(),
    );

    const plain = page.getByRole(...named("button", PASSAGES_COPY.kinds.plain));
    const selected = page.getByRole(...named("button", SELECTED_ROW));
    const highlighted = page.getByRole(...named("button", HIGHLIGHTED_ROW));
    const restBackground = getComputedStyle(plain.element()).backgroundColor;

    expect(getComputedStyle(selected.element()).backgroundColor).not.toBe(
      restBackground,
    );
    expect(getComputedStyle(highlighted.element()).backgroundColor).not.toBe(
      restBackground,
    );
  });
});
