// "use_case_use_on_phone": every page on a phone, by the rules of WCAG 2.2,
// in Chromium, WebKit and Firefox with touch (the ui-integration-touch project in
// vitest.config.mts). At 320 and 390 CSS px wide nothing scrolls sideways
// (1.4.10, Reflow), and every visible control is at least 24×24 CSS px
// (2.5.8, Target Size (Minimum)). A row of tabs stays one row, and scrolls
// sideways inside itself if it must. Each page is checked in every theme,
// because each theme sets its own spacing and fonts, which move the sizes.
// The pages are rendered from fixed data, in their layouts and the site's
// frame (phone-pages-test-kit.tsx), with the site's stylesheet
// (vitest.browser-setup.ts) and the theme's fonts (theme-fonts-test-kit.ts).

import type { JSX } from "react";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { readSignInLinkUser } from "@/accounts/sign-in-links.ts";
import type { getQuest, listQuests } from "@/quests/store.ts";
import { THEME_IDS, type ThemeId } from "@/themes/themes.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import {
  boxOfNow,
  MINIMUM_TARGET_PX,
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  settled,
  setViewport,
  type ViewportSize,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";

import { loadCodeHighlighting } from "../components/code-highlighting-test-kit.ts";
import {
  installThemeFonts,
  loadFonts,
} from "../themes/theme-fonts-test-kit.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
import {
  type MeasuredTarget,
  measureTargets,
  pageScrollWidth,
  smallTargets,
} from "../touch-targets-test-kit.ts";
import { PHONE_PAGES, type PhonePage } from "./phone-pages-test-kit.tsx";
import { inSiteFrame } from "./site-frame-test-kit.tsx";
import { siteHeaderAt } from "./site-header-test-kit.tsx";

vi.mock(
  import("@/experience/experience-store.ts"),
  () => import("../experience/experience-store-test-kit.ts"),
);

vi.mock(
  import("@/auth/current-user.ts"),
  () => import("../auth/current-user-test-kit.ts"),
);

// The stores the pages read, whose answers each PHONE_PAGES entry sets.
vi.mock(import("@/quests/store.ts"), () => ({
  getQuest: vi.fn<typeof getQuest>(),
  listQuests: vi.fn<typeof listQuests>(),
}));

vi.mock(import("@/accounts/sign-in-links.ts"), () => ({
  readSignInLinkUser: vi.fn<typeof readSignInLinkUser>(),
}));

vi.mock(import("@/accounts/sign-up-links.ts"), () => ({
  readSignUpEmail:
    vi.fn<typeof import("@/accounts/sign-up-links.ts").readSignUpEmail>(),
}));

// A sign-in link's page waits for the request; ChatView refreshes the page
// through the App Router.
vi.mock(import("next/server"), () => ({
  connection: (): Promise<void> => Promise.resolve(),
}));
vi.mock(
  import("next/navigation"),
  () => import("../components/router-test-kit.ts"),
);

// The pages' forms post to Server Actions, which these tests never run.
vi.mock(import("@/app/(stream)/(site)/login/actions.ts"), () => ({
  requestSignInLinkAction:
    vi.fn<
      typeof import("@/app/(stream)/(site)/login/actions.ts").requestSignInLinkAction
    >(),
}));
vi.mock(import("@/app/(stream)/(site)/login/link/actions.ts"), () => ({
  continueSignInAction:
    vi.fn<
      typeof import("@/app/(stream)/(site)/login/link/actions.ts").continueSignInAction
    >(),
}));
vi.mock(import("@/app/(stream)/(site)/(workspace)/quests/actions.ts"), () => ({
  startQuestAction:
    vi.fn<
      typeof import("@/app/(stream)/(site)/(workspace)/quests/actions.ts").startQuestAction
    >(),
}));
vi.mock(import("@/app/(stream)/(site)/(workspace)/profile/actions.ts"), () => ({
  setNameAction:
    vi.fn<
      typeof import("@/app/(stream)/(site)/(workspace)/profile/actions.ts").setNameAction
    >(),
}));
vi.mock(
  import("@/app/(stream)/(site)/(workspace)/settings/actions.ts"),
  () => ({
    setTimeZoneAction:
      vi.fn<
        typeof import("@/app/(stream)/(site)/(workspace)/settings/actions.ts").setTimeZoneAction
      >(),
    signOutAction:
      vi.fn<
        typeof import("@/app/(stream)/(site)/(workspace)/settings/actions.ts").signOutAction
      >(),
    signOutEverywhereAction:
      vi.fn<
        typeof import("@/app/(stream)/(site)/(workspace)/settings/actions.ts").signOutEverywhereAction
      >(),
  }),
);

// A touch screen's pointer, which the ui-integration-touch project's pages have.
const COARSE_POINTER = "(pointer: coarse)";

// What a page measures on a phone.
interface PhoneMeasures {
  readonly scrollWidth: number;
  // The open dialogs whose content is wider than they are, which scroll
  // sideways inside the page.
  readonly wideDialogs: readonly string[];
  readonly targets: readonly MeasuredTarget[];
  // The rows of tabs whose tabs don't all sit on one line.
  readonly wrappedTabRows: readonly string[];
  // The page's headings of the first level: its one heading.
  readonly pageHeadings: number;
}

// The rows of tabs a page may have, besides its tab lists: the Workshop's
// kinds.
const TAB_ROW_NAVIGATIONS: readonly string[] = [];

// The tab lists that aren't one row by design: the quest sidebar's six
// tabs, which wrap so that every one shows in its narrow width.
const WRAPPING_TAB_LISTS: readonly string[] = [TIMER_COPY.heading];

function tabRows(): ReturnType<typeof page.getByRole>[] {
  return [
    ...page
      .getByRole("tablist")
      .all()
      .filter(
        (row) =>
          !WRAPPING_TAB_LISTS.includes(
            row.element().getAttribute("aria-label") ?? "",
          ),
      ),
    ...TAB_ROW_NAVIGATIONS.flatMap((name) =>
      page.getByRole(...named("navigation", name)).all(),
    ),
  ];
}

// How many lines boxes sit on: a box starts a new line when its top is at
// or below the bottom of the line before, so tabs staggered a little, as
// ledger tabs not chosen are, still share one line.
function countLines(boxes: readonly DOMRect[]): number {
  let bottom = Number.NEGATIVE_INFINITY;
  const lineStarts = [...boxes]
    .sort((a, b) => a.top - b.top)
    .filter((box) => {
      const startsLine = Math.round(box.top) >= Math.round(bottom);
      bottom = Math.max(bottom, box.bottom);
      return startsLine;
    });
  return lineStarts.length;
}

// The names of the rows of tabs whose tabs don't all share one line.
function measureWrappedTabRows(): string[] {
  return tabRows().flatMap((row) => {
    const lines = countLines(
      row
        .getByRole("link", { includeHidden: true })
        .or(row.getByRole("button", { includeHidden: true }))
        .or(row.getByRole("tab", { includeHidden: true }))
        .elements()
        .map((tab) => boxOfNow(tab)),
    );
    if (lines > 1) {
      return [
        `${row.element().getAttribute("aria-label") ?? row.element().tagName}: ${lines}`,
      ];
    }
    return [];
  });
}

// Waits until the page shows its heading and each button laid out only
// once on screen.
async function waitForContent(phonePage: PhonePage): Promise<void> {
  await page.getByRole("heading", { level: 1 }).findElement();
  await Promise.all(
    (phonePage.laidOutWhenShown ?? []).map((name) =>
      page.getByRole(...named("button", name)).findElement(),
    ),
  );
  await settled();
}

// The names of the open dialogs whose content is wider than they are.
function measureWideDialogs(): string[] {
  return page
    .getByRole("dialog")
    .elements()
    .filter((dialog) => dialog.scrollWidth > dialog.clientWidth)
    .map((dialog) => dialog.getAttribute("aria-labelledby") ?? "dialog");
}

// Renders phonePage in theme at viewport, once its content and fonts have
// loaded, and measures it.
async function measureOnPhone(
  phonePage: PhonePage,
  viewport: ViewportSize,
  theme: ThemeId,
): Promise<PhoneMeasures> {
  applyTheme(theme);
  await setViewport(viewport);
  const content = await phonePage.render();
  let header: JSX.Element | undefined;
  if (phonePage.path !== undefined) {
    header = await siteHeaderAt(phonePage.path);
  }
  await render(await inSiteFrame(content, header));
  await waitForContent(phonePage);
  // Counted before a dialog opens and hides the page behind it.
  const pageHeadings = page
    .getByRole("heading", { level: 1 })
    .elements().length;
  await phonePage.open?.();
  await loadFonts();
  return {
    scrollWidth: pageScrollWidth(),
    wideDialogs: measureWideDialogs(),
    targets: await measureTargets(),
    wrappedTabRows: measureWrappedTabRows(),
    pageHeadings,
  };
}

vi.mock(
  import("@/visits/signed-in-days-store.ts"),
  () => import("../visits/signed-in-days-store-test-kit.ts"),
);

describe("phone pages", () => {
  beforeAll(async () => {
    installThemeFonts();
    await loadCodeHighlighting("python");
  });

  beforeEach(() => {
    document.documentElement.classList.add("h-full");
    document.body.classList.add("flex", "min-h-full", "flex-col");
  });

  // One test per page, width and theme.
  describe("use_case_use_on_phone", () => {
    test("the pages are on a touch screen", {
      tags: ["visual-pointer"],
    }, () => {
      expect(matchMedia(COARSE_POINTER).matches).toBe(true);
    });

    const widths = [
      { viewport: NARROWEST_VIEWPORT, wrappedTabs: true },
      { viewport: PHONE_VIEWPORT, wrappedTabs: false },
    ];

    describe.each(widths)(
      "at $viewport.width px",
      ({ viewport, wrappedTabs }) => {
        const phonePages = THEME_IDS.flatMap((theme) =>
          PHONE_PAGES.map((phonePage) => {
            let expectedWrappedRows: readonly string[] = [];
            if (wrappedTabs) {
              expectedWrappedRows = phonePage.wrappedTabRowsAt320 ?? [];
            }
            return {
              theme,
              phonePage,
              name: phonePage.name,
              expectedWrappedRows,
            };
          }),
        );

        test.for(phonePages)(
          "$name in $theme",
          {
            tags: ["visual-pointer"],
          },
          async ({ phonePage, expectedWrappedRows, theme }) => {
            const {
              scrollWidth,
              wideDialogs,
              targets,
              wrappedTabRows,
              pageHeadings,
            } = await measureOnPhone(phonePage, viewport, theme);

            // Compared with the width set, as a phone zooms out to fit
            // content wider than its screen.
            expect(scrollWidth, "no sideways scroll").toBeLessThanOrEqual(
              viewport.width,
            );
            expect(wideDialogs, "no sideways scroll in a dialog").toStrictEqual(
              [],
            );
            expect(
              wrappedTabRows,
              "tabs follow the approved row layout",
            ).toStrictEqual(expectedWrappedRows);
            expect(pageHeadings, "one page heading").toBe(1);
            expect(
              smallTargets(targets),
              `every control at least ${MINIMUM_TARGET_PX}×${MINIMUM_TARGET_PX} px`,
            ).toStrictEqual([]);
            expect(
              targets.map(({ control }) => control),
              "the controls laid out only on screen were measured",
            ).toStrictEqual(
              expect.arrayContaining(
                (phonePage.laidOutWhenShown ?? []).map(
                  (name) => `button "${name}"`,
                ),
              ),
            );
          },
        );
      },
    );
  });
});
