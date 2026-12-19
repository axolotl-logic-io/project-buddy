import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type {
  signOutAction,
  signOutEverywhereAction,
} from "@/actions/accounts/settings.ts";
import { ACCOUNT_COPY } from "@/shared/presentation/copy/account.ts";
import { settingsErrorFixture } from "../../../../stories/fixtures/app/settings/sign-out-buttons.fixture.tsx";
import { named } from "../../../support/stable/named.ts";

const actions = vi.hoisted(() => ({
  signOutAction: vi.fn<typeof signOutAction>(),
  signOutEverywhereAction: vi.fn<typeof signOutEverywhereAction>(),
}));
vi.mock(import("@/actions/accounts/settings.ts"), () => actions);
const signOut = page.getByRole(...named("button", ACCOUNT_COPY.signOut));

describe("sign out buttons", () => {
  test("keeps both sign-out actions available when Settings fails", {
    tags: ["feedback-recovery"],
  }, async () => {
    const retry = vi.fn<() => void>();
    await render(settingsErrorFixture({ retry }));

    await expect.element(signOut).toBeVisible();
    await expect
      .element(
        page.getByRole(...named("button", ACCOUNT_COPY.signOutEverywhere)),
      )
      .toBeVisible();
  });
});
