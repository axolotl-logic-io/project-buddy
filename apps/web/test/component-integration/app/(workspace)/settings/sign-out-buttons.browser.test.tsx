import { expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type {
  signOutAction,
  signOutEverywhereAction,
} from "@/app/(stream)/(site)/(workspace)/settings/actions.ts";
import SettingsError from "@/app/(stream)/(site)/(workspace)/settings/error.tsx";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { named } from "../../../../support/stable/named.ts";

const actions = vi.hoisted(() => ({
  signOutAction: vi.fn<typeof signOutAction>(),
  signOutEverywhereAction: vi.fn<typeof signOutEverywhereAction>(),
}));
vi.mock(
  import("@/app/(stream)/(site)/(workspace)/settings/actions.ts"),
  () => actions,
);
const signOut = page.getByRole(...named("button", ACCOUNT_COPY.signOut));

test("Settings keeps both sign-out actions when the page fails", {
  tags: ["feedback-recovery"],
}, async () => {
  const retry = vi.fn<() => void>();
  await render(
    <SettingsError error={new Error("Balance unavailable")} retry={retry} />,
  );

  await expect.element(signOut).toBeVisible();
  await expect
    .element(page.getByRole(...named("button", ACCOUNT_COPY.signOutEverywhere)))
    .toBeVisible();
});
