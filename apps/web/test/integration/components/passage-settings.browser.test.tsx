import { SAVED_GOAL, passageSettingsFixture } from "../../../stories/fixtures/components/passage-settings.fixture.tsx";
import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { savePassageAction } from "@/actions/passages/passage-actions.ts";
import { ESSAY_COPY } from "@/shared/presentation/copy/essay.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { boxOfNow } from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";




describe("Essay passage settings", () => {
  test("cancelling an essay goal edit keeps the outline and saved goal", async () => {
    await render(
      passageSettingsFixture(),
    );
    const gear = page.getByRole(...named("button", PASSAGES_COPY.settings));
    const outline = page.getByRole("main").element();
    const outlineBefore = boxOfNow(outline);

    await gear.click();
    const dialog = page.getByRole(...named("dialog", PASSAGES_COPY.settings));
    const goal = dialog.getByRole(...named("spinbutton", ESSAY_COPY.wordGoal));

    await expect.element(goal).toHaveFocus();

    await goal.fill("1501");

    expect(boxOfNow(outline).top).toBe(outlineBefore.top);
    expect(boxOfNow(outline).height).toBe(outlineBefore.height);

    await dialog.getByRole(...named("button", ESSAY_COPY.cancel)).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(gear).toHaveFocus();
    expect(vi.mocked(savePassageAction)).not.toHaveBeenCalled();

    await gear.click();

    await expect.element(goal).toHaveValue(SAVED_GOAL);
  });
});
