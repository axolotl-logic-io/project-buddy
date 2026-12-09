import { beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type {
  setFeaturesAction,
  setTimeZoneAction,
  signOutAction,
  signOutEverywhereAction,
} from "@/app/(stream)/(site)/(workspace)/settings/actions.ts";
import SettingsLayout from "@/app/(stream)/(site)/(workspace)/settings/layout.tsx";
import SettingsPage from "@/app/(stream)/(site)/(workspace)/settings/page.tsx";
import { playSound } from "@/sounds/sound-effects.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { FEATURES_COPY } from "@/ui/copy/features.ts";
import { SOUNDS_COPY } from "@/ui/copy/sounds.ts";
import { THEME_COPY } from "@/ui/copy/theme.ts";
import { WORKSPACES_COPY } from "@/ui/copy/workspaces.ts";
import {
  effects,
  listenForSounds,
} from "../../../../support/sound-test-kit.ts";
import { chooseOption } from "../../../../support/stable/combobox.browser.ts";
import { named } from "../../../../support/stable/named.ts";
import {
  SIGNED_IN_USER,
  SIGNED_OUT_REDIRECT,
  signInAs,
  signOut,
} from "../../../auth/current-user-test-kit.ts";

const actions = vi.hoisted(() => ({
  setFeaturesAction: vi.fn<typeof setFeaturesAction>(),
  setTimeZoneAction: vi.fn<typeof setTimeZoneAction>(),
  signOutAction: vi.fn<typeof signOutAction>(),
  signOutEverywhereAction: vi.fn<typeof signOutEverywhereAction>(),
}));
vi.mock(
  import("@/app/(stream)/(site)/(workspace)/settings/actions.ts"),
  () => actions,
);
vi.mock(
  import("@/auth/current-user.ts"),
  () => import("../../../auth/current-user-test-kit.ts"),
);

describe("Settings", () => {
  beforeEach(() => {
    signInAs(SIGNED_IN_USER);
  });

  test("shows appearance and security together, without a name field", {
    tags: ["discoverability"],
  }, async () => {
    await render(SettingsLayout({ children: await SettingsPage() }));

    await expect
      .element(page.getByRole(...named("heading", WORKSPACES_COPY.appearance)))
      .toBeVisible();
    await expect
      .element(page.getByRole(...named("radio", THEME_COPY.modes.dark)))
      .toBeVisible();
    await expect
      .element(page.getByRole(...named("button", ACCOUNT_COPY.signOut)))
      .toBeVisible();
    await expect
      .element(page.getByRole(...named("textbox", ACCOUNT_COPY.nameLabel)))
      .not.toBeInTheDocument();
    await expect.element(page.getByRole("tab")).not.toBeInTheDocument();
  });

  test("use_case_choose_sounds", async () => {
    const played = listenForSounds();
    const screen = await render(
      SettingsLayout({ children: await SettingsPage() }),
    );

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
    await render(SettingsLayout({ children: await SettingsPage() }));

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
    await render(SettingsLayout({ children: await SettingsPage() }));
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

  test("use_case_turn_on_rites", async () => {
    signInAs({ ...SIGNED_IN_USER, ritesEnabled: false });
    actions.setFeaturesAction.mockResolvedValue({
      kind: "saved",
      ritesEnabled: true,
    });
    await render(SettingsLayout({ children: await SettingsPage() }));
    const rites = page.getByRole(...named("checkbox", FEATURES_COPY.rites));

    await expect
      .element(page.getByRole(...named("heading", FEATURES_COPY.heading)))
      .toBeVisible();
    await expect.element(rites).not.toBeChecked();

    await rites.click();
    await page.getByRole(...named("button", FEATURES_COPY.save)).click();

    await expect.element(page.getByText(FEATURES_COPY.saved)).toBeVisible();
    await expect.element(rites).toBeChecked();

    const [, form] = actions.setFeaturesAction.mock.calls[0] ?? [];

    expect(form?.get("rites")).toBe("on");
  });

  test("a refused time zone says to choose one from the list", {
    tags: ["feedback-recovery"],
  }, async () => {
    actions.setTimeZoneAction.mockResolvedValue({
      kind: "invalid",
      message: ACCOUNT_COPY.timeZoneUnknown,
    });
    await render(SettingsLayout({ children: await SettingsPage() }));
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
