// "use_case_home_streaks" in use-cases: the ribbon at the top of Home links
// to Quests, the Grimoire, the Timer and the Badlands, named as the site panel's Places
// names them. The Grimoire's link shows only to a user who turned on Rites. On the narrowest phone the four links stay on one line, each
// a touch target's height, and none runs past the ribbon. The theme fonts
// are loaded, since the links' widths depend on them.
// test/component-integration/app/phone-pages.touch.browser.test.tsx checks
// Home's reflow as a whole.

import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { HomePlaces } from "@/components/home-places.tsx";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import {
  installThemeFonts,
  loadFonts,
} from "../themes/theme-fonts-test-kit.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";

const PLACES = [
  { name: QUESTS_COPY.headerLink, href: "/quests" },
  { name: GRIMOIRE_COPY.heading, href: "/grimoire" },
  { name: TIMER_COPY.panelLink, href: "/timer" },
  { name: FIGHTS_COPY.badlands, href: "/badlands" },
] as const;

// The site's --target-size, a touch target's height.
const TARGET_PX = 44;

function ribbon(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("navigation", SITE_PANEL_COPY.placesLabel));
}

describe("place names on Home", () => {
  beforeAll(() => {
    installThemeFonts();
  });

  beforeEach(() => {
    applyTheme("parchment");
  });

  describe("use_case_home_streaks", () => {
    test("links to Quests, the Grimoire, the Timer and the Badlands", {
      tags: ["discoverability"],
    }, async () => {
      await setViewport(LAPTOP_VIEWPORT);
      await render(<HomePlaces rites={true} />);
      const links = ribbon().getByRole("link");

      expect(links.elements()).toHaveLength(PLACES.length);

      await Promise.all(
        PLACES.map(async ({ name, href }) => {
          const link = ribbon().getByRole(...named("link", name));

          await expect.element(link).toBeVisible();
          await expect.element(link).toHaveAttribute("href", href);
        }),
      );
    });

    test("centers the three links when Rites are off", {
      tags: ["discoverability"],
    }, async () => {
      await setViewport(LAPTOP_VIEWPORT);
      await render(<HomePlaces rites={false} />);

      expect(
        ribbon()
          .getByRole("link")
          .elements()
          .map((link) => link.textContent),
      ).toStrictEqual(
        PLACES.filter(({ href }) => href !== "/grimoire").map(
          ({ name }) => name,
        ),
      );

      const nav = boxOfNow(ribbon());
      const quests = boxOfNow(
        ribbon().getByRole(...named("link", QUESTS_COPY.headerLink)),
      );
      const badlands = boxOfNow(
        ribbon().getByRole(...named("link", FIGHTS_COPY.badlands)),
      );

      expect(quests.left - nav.left).toBeCloseTo(nav.right - badlands.right, 1);
    });

    test("keeps its links on one line on the narrowest phone", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(NARROWEST_VIEWPORT);
      await render(<HomePlaces rites={true} />);
      await loadFonts();
      const nav = boxOfNow(ribbon());
      const boxes = PLACES.map(({ name }) =>
        boxOfNow(ribbon().getByRole(...named("link", name))),
      );
      for (const box of boxes) {
        expect(box.top).toBe(boxes[0]?.top);
        expect(box.height).toBeGreaterThanOrEqual(TARGET_PX);
        expect(box.left).toBeGreaterThanOrEqual(nav.left);
        expect(box.right).toBeLessThanOrEqual(nav.right);
      }
    });
  });
});
