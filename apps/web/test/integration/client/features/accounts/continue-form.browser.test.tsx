import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { continueSignInAction } from "@/actions/accounts/continue-sign-in.ts";
import {
  DEFAULT_TIME_ZONE,
  localTimeZone,
  timeZoneChoices,
} from "@/shared/domain/accounts/time-zone.ts";
import { ACCOUNT_COPY } from "@/shared/presentation/copy/account.ts";
import { LINK_PAGE_COPY } from "@/shared/presentation/copy/login.ts";
import {
  continueForm2Fixture,
  continueForm3Fixture,
  continueFormFixture,
} from "../../../../../stories/fixtures/client/features/accounts/continue-form.fixture.tsx";
import { holdAction } from "../../../../support/hold-action-test-kit.ts";
import { chooseOption } from "../../../../support/stable/combobox.browser.ts";
import { named } from "../../../../support/stable/named.ts";

const actions = vi.hoisted(() => ({
  continueSignInAction: vi.fn<typeof continueSignInAction>(),
}));
vi.mock(import("@/actions/accounts/continue-sign-in.ts"), () => actions);

const TIME_ZONES = timeZoneChoices();

describe("sign-in continuation", () => {
  test("signup requires a name, and a refused name keeps its text and takes focus with its error", {
    tags: ["feedback-recovery"],
  }, async () => {
    actions.continueSignInAction.mockResolvedValue({
      kind: "invalid",
      message: LINK_PAGE_COPY.nameInvalid,
    });
    await render(continueFormFixture({ TIME_ZONES }));
    const name = page.getByRole(...named("textbox", ACCOUNT_COPY.nameLabel));

    await expect.element(name).toBeRequired();

    await name.fill("{Mabel}");
    await page.getByRole(...named("button", LINK_PAGE_COPY.continue)).click();

    await expect.element(name).toHaveValue("{Mabel}");
    await expect.element(name).toBeInvalid();
    await expect
      .element(page.getByText(LINK_PAGE_COPY.nameInvalid))
      .toBeVisible();
    await expect.element(name).toHaveFocus();
    await expect
      .element(name)
      .toHaveAccessibleDescription(LINK_PAGE_COPY.nameInvalid);

    const form = actions.continueSignInAction.mock.lastCall?.[0];

    expect(form?.get("name")).toBe("{Mabel}");
    expect(form?.get("token")).toBe("verification");
    expect(form?.get("next")).toBe("/library");
  });

  test("existing account sign-in offers Continue without asking for a name", {
    tags: ["discoverability"],
  }, async () => {
    await render(continueForm2Fixture({ TIME_ZONES }));

    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
    await expect.element(page.getByRole("combobox")).not.toBeInTheDocument();
    await expect
      .element(page.getByRole(...named("button", LINK_PAGE_COPY.continue)))
      .toBeEnabled();
  });

  test("use_case_sign_up offers the browser's time zone, and sends the one chosen", async () => {
    const sent = holdAction(actions.continueSignInAction);
    await render(continueForm3Fixture({ TIME_ZONES }));
    const timeZone = page.getByRole(
      ...named("combobox", ACCOUNT_COPY.timeZoneLabel),
    );

    await expect
      .element(timeZone)
      .toHaveValue(
        (localTimeZone(TIME_ZONES) ?? DEFAULT_TIME_ZONE).replaceAll("_", " "),
      );

    await chooseOption(timeZone, "Pacific/Auckland");
    await page
      .getByRole(...named("textbox", ACCOUNT_COPY.nameLabel))
      .fill("Mabel");
    await page.getByRole(...named("button", LINK_PAGE_COPY.continue)).click();
    const [form] = await sent.called;

    expect(form.get("timeZone")).toBe("Pacific/Auckland");

    sent.answer({ kind: "idle" });
  });
});
