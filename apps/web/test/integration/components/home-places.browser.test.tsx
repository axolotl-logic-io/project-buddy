// Home's places stay in one row on the narrowest phone.

import { homePlacesFixture } from "../../../stories/fixtures/components/home-places.fixture.tsx";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { FIGHTS_COPY } from "@/shared/presentation/copy/fights.ts";
import { LIBRARY_COPY } from "@/shared/presentation/copy/library.ts";
import { SITE_PANEL_COPY } from "@/shared/presentation/copy/site.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";
import {
  installThemeFonts,
  loadFonts,
} from "../themes/theme-fonts-test-kit.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
import {
  boxOfNow,
  NARROWEST_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";

const PLACES = [
  LIBRARY_COPY.name,
  TIMER_COPY.panelLink,
  FIGHTS_COPY.badlands,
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
    applyTheme();
  });

  describe("use_case_home_streaks", () => {
    test("keeps its links on one line on the narrowest phone", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(NARROWEST_VIEWPORT);
      await render(homePlacesFixture());
      await loadFonts();
      const nav = boxOfNow(ribbon());
      const boxes = PLACES.map((name) =>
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
