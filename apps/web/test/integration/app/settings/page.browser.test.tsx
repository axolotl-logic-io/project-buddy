import { beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type {
  setTimeZoneAction,
  signOutAction,
  signOutEverywhereAction,
} from "@/actions/accounts/settings.ts";
import SettingsPage from "@/app/settings/page.tsx";
import { playSound } from "@/client/features/sounds/sound-effects.ts";
import { ACCOUNT_COPY } from "@/shared/presentation/copy/account.ts";
import { SOUNDS_COPY } from "@/shared/presentation/copy/sounds.ts";
import { THEME_COPY } from "@/shared/presentation/copy/theme.ts";
import { WORKSPACES_COPY } from "@/shared/presentation/copy/workspaces.ts";
import { inPageFrame } from "../../../../stories/fixtures/app/page-frame.fixture.tsx";
import { settingsPageWithColumnMarker } from "../../../../stories/fixtures/app/settings/page.fixture.tsx";
import { effects, listenForSounds } from "../../../support/sound-test-kit.ts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  setViewport,
} from "../../../support/stable/browser.ts";
import { chooseOption } from "../../../support/stable/combobox.browser.ts";
import { named } from "../../../support/stable/named.ts";
import {
  SIGNED_IN_USER,
  SIGNED_OUT_REDIRECT,
  signInAs,
  signOut,
} from "../../auth/current-user-test-kit.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";

const actions = vi.hoisted(() => ({
  setTimeZoneAction: vi.fn<typeof setTimeZoneAction>(),
  signOutAction: vi.fn<typeof signOutAction>(),
  signOutEverywhereAction: vi.fn<typeof signOutEverywhereAction>(),
}));
vi.mock(import("@/actions/accounts/settings.ts"), () => actions);
vi.mock(
  import("@/server/auth/current-user.ts"),
  () => import("../../auth/current-user-test-kit.ts"),
);

describe("Settings", () => {
  beforeEach(() => {
    signInAs(SIGNED_IN_USER);
  });

  test("shows appearance and security together, without a name field", {
    tags: ["discoverability"],
  }, async () => {
    await render(inPageFrame(await SettingsPage()));

    await expect
      .element(page.getByRole(...named("heading", WORKSPACES_COPY.appearance)))
      .toBeVisible();
    await expect
      .element(
        page.getByRole(
          ...named("radio", THEME_COPY.themes["espresso-leather"]),
        ),
      )
      .toBeVisible();
    await expect
      .element(page.getByRole(...named("button", ACCOUNT_COPY.signOut)))
      .toBeVisible();
    await expect
      .element(page.getByRole(...named("textbox", ACCOUNT_COPY.nameLabel)))
      .not.toBeInTheDocument();
    await expect.element(page.getByRole("tab")).not.toBeInTheDocument();
  });

  test("aligns the Settings panels with the page column on a phone", {
    tags: ["visual-pointer"],
  }, async () => {
    applyTheme();
    await setViewport(NARROWEST_VIEWPORT);
    try {
      const columnEdge = "Start of the page content";
      await render(
        inPageFrame(
          settingsPageWithColumnMarker(columnEdge, await SettingsPage()),
        ),
      );

      const appearance = page.getByRole(
        ...named("region", WORKSPACES_COPY.appearance),
      );
      const panel = boxOfNow(appearance);
      const column = boxOfNow(page.getByText(columnEdge));

      expect(panel.left).toBe(column.left);
      expect(panel.right).toBe(column.right);
    } finally {
      await setViewport(LAPTOP_VIEWPORT);
    }
  });

  test("use_case_choose_sounds", async () => {
    const played = listenForSounds();
    const screen = await render(inPageFrame(await SettingsPage()));

    await expect
      .element(page.getByRole(...named("heading", SOUNDS_COPY.heading)))
      .toBeVisible();

    const timer = page.getByRole(...named("switch", SOUNDS_COPY.kinds.timer));
    const experience = page.getByRole(
      ...named("switch", SOUNDS_COPY.kinds.experience),
    );

    await expect.element(timer).toBeChecked();
    await expect.element(experience).not.toBeChecked();
    await expect
      .element(experience)
      .toHaveAccessibleDescription(SOUNDS_COPY.hints.experience);

    await experience.click();
    await timer.click();

    await expect.element(experience).toBeChecked();
    await expect.element(timer).not.toBeChecked();

    playSound("work-begins");
    playSound("small-gain");

    expect(played()).toStrictEqual(effects("small-gain"));

    // The browser keeps the choices for the next page.
    await screen.unmount();
    await render(inPageFrame(await SettingsPage()));

    await expect
      .element(page.getByRole(...named("switch", SOUNDS_COPY.kinds.experience)))
      .toBeChecked();
    await expect
      .element(page.getByRole(...named("switch", SOUNDS_COPY.kinds.timer)))
      .not.toBeChecked();
  });

  test("use_case_set_time_zone", async () => {
    signInAs({ ...SIGNED_IN_USER, timeZone: "America/Chicago" });
    actions.setTimeZoneAction.mockResolvedValue({ kind: "saved" });
    await render(inPageFrame(await SettingsPage()));
    const field = page.getByRole(
      ...named("combobox", ACCOUNT_COPY.timeZoneLabel),
    );

    await expect.element(field).toHaveValue("America/Chicago");

    await chooseOption(field, "Europe/Lisbon");
    await page.getByRole(...named("button", ACCOUNT_COPY.saveTimeZone)).click();

    await expect
      .element(page.getByText(ACCOUNT_COPY.timeZoneSaved))
      .toBeVisible();

    const [, form] = actions.setTimeZoneAction.mock.calls[0] ?? [];

    expect(form?.get("timeZone")).toBe("Europe/Lisbon");
  });

  test("a refused time zone says to choose one from the list", {
    tags: ["feedback-recovery"],
  }, async () => {
    actions.setTimeZoneAction.mockResolvedValue({
      kind: "invalid",
      message: ACCOUNT_COPY.timeZoneUnknown,
    });
    await render(inPageFrame(await SettingsPage()));
    await page.getByRole(...named("button", ACCOUNT_COPY.saveTimeZone)).click();

    await expect
      .element(page.getByText(ACCOUNT_COPY.timeZoneUnknown))
      .toBeVisible();
  });

  test("sends a signed-out visitor to sign in", {
    tags: ["navigation-context"],
  }, async () => {
    signOut();

    await expect(SettingsPage()).rejects.toThrow(SIGNED_OUT_REDIRECT);
  });
});
