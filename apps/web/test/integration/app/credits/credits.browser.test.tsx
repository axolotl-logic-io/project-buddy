import type { JSX } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import SignInPage from "@/app/login/page.tsx";
import { CREDITS_COPY } from "@/shared/presentation/copy/credits.ts";
import {
  creditsPageFixture,
  notFoundFixture,
} from "../../../../stories/fixtures/app/credits/credits.fixture.tsx";
import { inSiteFrame } from "../../../../stories/fixtures/app/site-frame.fixture.tsx";
import { openPanel } from "../../../support/parts/site-panel/browser.ts";
import { tabForward } from "../../../support/stable/browser.ts";
import { named } from "../../../support/stable/named.ts";
import {
  SIGNED_IN_USER,
  signInAs,
  signOut,
} from "../../auth/current-user-test-kit.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";

// The signed-in header records visible visits and refreshes through the router.
vi.mock(
  import("next/navigation"),
  () => import("../../components/router-test-kit.ts"),
);

// The header reads the experience total for feedback after saves.
vi.mock(
  import("@/server/writes/experience/experience-store.ts"),
  () => import("../../experience/experience-store-test-kit.ts"),
);
vi.mock(
  import("@/server/reads/experience/experience-reads.ts"),
  () => import("../../experience/experience-reads-test-kit.ts"),
);

vi.mock(
  import("@/server/auth/current-user.ts"),
  () => import("../../auth/current-user-test-kit.ts"),
);
// The rendered controls do not submit Server Actions in this case.
vi.mock(import("@/actions/accounts/request-sign-in-link.ts"), () => ({
  requestSignInLinkAction:
    vi.fn<
      typeof import("@/actions/accounts/request-sign-in-link.ts").requestSignInLinkAction
    >(),
}));

// Pages whose site panel offers Credits: public pages for a visitor, and a
// signed-in page.
const PAGES: readonly {
  name: string;
  setSession: () => void;
  content: () => JSX.Element | Promise<JSX.Element>;
}[] = [
  {
    name: "the sign-in page",
    setSession: signOut,
    content: SignInPage,
  },
  {
    name: "the not-found page",
    setSession: signOut,
    content: () => notFoundFixture(),
  },
  {
    name: "the Credits page",
    setSession: () => {
      signInAs(SIGNED_IN_USER);
    },
    content: () => creditsPageFixture(),
  },
];

// Stops a clicked link from leaving the test's page.
function stayOnThisPage(event: MouseEvent): void {
  event.preventDefault();
}

describe("Credits", () => {
  beforeEach(() => {
    applyTheme();
  });

  describe("use_case_see_icon_credit", () => {
    test.for(PAGES)(
      "the site panel on $name links to Credits, and following it closes the panel",
      {
        tags: ["navigation-context"],
      },
      async ({ setSession, content }) => {
        setSession();
        await render(await inSiteFrame(await content()));

        expect(page.getByRole("contentinfo").query()).toBeNull();

        await openPanel();
        const credits = page
          .getByRole("dialog")
          .getByRole(...named("link", CREDITS_COPY.panelLink));

        await expect.element(credits).toBeVisible();
        await expect.element(credits).toHaveAttribute("href", "/credits");

        // Stop the browser's navigation after React handles the click.
        globalThis.addEventListener("click", stayOnThisPage);
        try {
          await credits.click();

          await expect.poll(() => page.getByRole("dialog").query()).toBeNull();
        } finally {
          globalThis.removeEventListener("click", stayOnThisPage);
        }
      },
    );

    test("credits icons and sounds for signed-out visitors", {
      tags: ["discoverability"],
    }, async () => {
      signOut();
      await render(await inSiteFrame(creditsPageFixture()));

      await expect
        .element(page.getByRole(...named("heading", CREDITS_COPY.heading)))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("link", CREDITS_COPY.iconLibrary)))
        .toHaveAttribute("href", "https://lucide.dev");

      const iconLicense = page.getByRole(
        ...named("link", CREDITS_COPY.iconLicense),
      );

      await expect
        .element(iconLicense)
        .toHaveAttribute("href", "/licenses/lucide.txt");
      await expect.element(iconLicense).toHaveAttribute("rel", "license");

      page
        .getByRole(...named("link", CREDITS_COPY.iconLibrary))
        .element()
        .focus();
      await tabForward();

      await expect.element(iconLicense).toHaveFocus();

      const soundLicense = page.getByRole(
        ...named("link", CREDITS_COPY.soundLicense),
      );

      await expect
        .element(soundLicense)
        .toHaveAttribute("href", "/licenses/sound-effects.txt");

      const packLinks = CREDITS_COPY.soundPacks.map(({ title }) =>
        page
          .getByRole(...named("link", title))
          .element()
          .getAttribute("href"),
      );

      expect(packLinks).toStrictEqual(
        CREDITS_COPY.soundPacks.map(({ href }) => href),
      );

      const soundCredit = page
        .getByRole("paragraph")
        .filter({ has: soundLicense })
        .element().textContent;
      const uncredited = CREDITS_COPY.soundPacks.filter(
        ({ title, author }) => !soundCredit.includes(`${title} by ${author}`),
      );

      expect(uncredited).toStrictEqual([]);
      await expect.element(soundLicense).toHaveAttribute("rel", "license");
    });

    test("credits the monster art to game-icons.net", {
      tags: ["discoverability"],
    }, async () => {
      signOut();
      await render(await inSiteFrame(creditsPageFixture()));

      await expect
        .element(page.getByRole(...named("link", CREDITS_COPY.artSourceName)))
        .toHaveAttribute("href", CREDITS_COPY.artSource);

      const artLicense = page.getByRole(
        ...named("link", CREDITS_COPY.artLicense),
      );

      await expect
        .element(artLicense)
        .toHaveAttribute("href", "/licenses/monster-art.txt");
      await expect.element(artLicense).toHaveAttribute("rel", "license");
      await expect
        .element(page.getByRole("paragraph").filter({ has: artLicense }))
        .toHaveTextContent(
          `Monster and badge art by Lorc, Cathelineau and Delapouite, from ${CREDITS_COPY.artSourceName}, licensed under the ${CREDITS_COPY.artLicense}.`,
        );
    });
  });
});
