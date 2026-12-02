import { expect } from "@playwright/test";
import { LOGIN_COPY } from "@/ui/copy/login.ts";
import { SIGNUP_COPY } from "@/ui/copy/signup.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { test } from "../support/playwright/fixtures.ts";
import { named } from "../support/stable/named.ts";
import {
  click,
  open,
  reduceMotion,
  revisit,
  settled,
  whenHydrated,
} from "../support/stable/playwright.ts";
import { holdPageResponse } from "./hold-page-response.ts";

const SIGNUP_REQUEST = /\/signup(?:\?|$)/u;

test.describe("navigation between sign-in and sign-up", () => {
  test("use_case_change_auth_page", { tag: "@feedback-recovery" }, async ({
    page,
  }) => {
    const signUp = page.getByRole(...named("link", LOGIN_COPY.signUpLink));
    const band = page.getByRole(...named("region", SITE_COPY.breadcrumbs));
    const status = band.getByRole("status");
    const signInIntro = page.getByText(LOGIN_COPY.intro);
    const signUpIntro = page.getByText(SIGNUP_COPY.intro);
    await holdPageResponse(
      page,
      SIGNUP_REQUEST,
      async ({ requested, release }) => {
        await open(page, "/login");
        await whenHydrated(signUp);
        // The sign-in header streams and hydrates on its own, after the rest of
        // the page. Until it has, the band is its loading stand-in, which is
        // busy already, so the page settles before it changes.
        await settled(page);
        await click(signUp, { noWaitAfter: true, state: "pending" });
        await requested;
        await expect(signInIntro).toBeVisible();
        await expect(signUpIntro).toHaveCount(0);
        await expect(band).toHaveAttribute("aria-busy", "true");
        await expect(status).toHaveText(SITE_COPY.loading);
        expect(
          await status.evaluate(
            (node) => node.getAnimations({ subtree: true }).length,
          ),
        ).toBeGreaterThan(0);

        await reduceMotion(page);
        expect(
          await status.evaluate(
            (node) => node.getAnimations({ subtree: true }).length,
          ),
        ).toBe(0);
        await expect(status).toBeVisible();

        release();
        await expect(signUpIntro).toBeVisible();
        await expect(signInIntro).toBeHidden();
        await expect(band).not.toHaveAttribute("aria-busy");
        await expect(status).toBeEmpty();
      },
    );

    await revisit(page, "back");
    await expect(signInIntro).toBeVisible();
    await expect(band).not.toHaveAttribute("aria-busy");

    await revisit(page, "forward");
    await expect(signUpIntro).toBeVisible();
    await expect(band).not.toHaveAttribute("aria-busy");
  });
});
