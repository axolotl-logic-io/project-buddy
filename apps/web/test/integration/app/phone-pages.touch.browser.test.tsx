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
import type { readSignInLinkUser } from "@/server/reads/accounts/sign-in-link-reads.ts";
import type { getGrimoire } from "@/server/reads/grimoires/grimoire-reads.ts";
import type { readSharedTimer } from "@/server/reads/timer/current-timer-reads.ts";
import type { listGrimoires } from "@/server/writes/grimoires/store.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";
import { THEMES, type Theme } from "@/shared/presentation/themes/themes.ts";
import { inSiteFrame } from "../../../stories/fixtures/app/site-frame.fixture.tsx";
import { siteHeaderAt } from "../../../stories/fixtures/app/site-header.fixture.tsx";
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
import {
  installThemeFonts,
  loadFonts,
} from "../themes/theme-fonts-test-kit.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
import {
  type MeasuredTarget,
  measureTargets,
  pagePassageWidth,
  smallTargets,
} from "../touch-targets-test-kit.ts";
import { PHONE_PAGES, type PhonePage } from "./phone-pages-test-kit.tsx";

vi.mock(
  import("@/server/writes/experience/experience-store.ts"),
  () => import("../experience/experience-store-test-kit.ts"),
);
vi.mock(
  import("@/server/reads/experience/experience-reads.ts"),
  () => import("../experience/experience-reads-test-kit.ts"),
);

vi.mock(
  import("@/server/auth/current-user.ts"),
  () => import("../auth/current-user-test-kit.ts"),
);

// The stores the pages read, whose answers each PHONE_PAGES entry sets.
vi.mock(import("@/server/reads/grimoires/grimoire-reads.ts"), () => ({
  getGrimoire: vi.fn<typeof getGrimoire>(),
}));
vi.mock(import("@/server/writes/grimoires/store.ts"), () => ({
  listGrimoires: vi.fn<typeof listGrimoires>(),
}));

vi.mock(import("@/server/reads/accounts/sign-in-link-reads.ts"), () => ({
  readSignInLinkUser: vi.fn<typeof readSignInLinkUser>(),
}));

vi.mock(import("@/server/reads/accounts/sign-up-link-reads.ts"), () => ({
  readSignUpEmail:
    vi.fn<
      typeof import("@/server/reads/accounts/sign-up-link-reads.ts").readSignUpEmail
    >(),
}));

vi.mock(import("@/server/reads/timer/current-timer-reads.ts"), () => ({
  readSharedTimer: vi.fn<typeof readSharedTimer>(),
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
vi.mock(import("@/actions/accounts/request-sign-in-link.ts"), () => ({
  requestSignInLinkAction:
    vi.fn<
      typeof import("@/actions/accounts/request-sign-in-link.ts").requestSignInLinkAction
    >(),
}));
vi.mock(import("@/actions/accounts/continue-sign-in.ts"), () => ({
  continueSignInAction:
    vi.fn<
      typeof import("@/actions/accounts/continue-sign-in.ts").continueSignInAction
    >(),
}));
vi.mock(import("@/actions/accounts/profile.ts"), () => ({
  setNameAction:
    vi.fn<typeof import("@/actions/accounts/profile.ts").setNameAction>(),
}));
vi.mock(import("@/actions/accounts/settings.ts"), () => ({
  setTimeZoneAction:
    vi.fn<typeof import("@/actions/accounts/settings.ts").setTimeZoneAction>(),
  signOutAction:
    vi.fn<typeof import("@/actions/accounts/settings.ts").signOutAction>(),
  signOutEverywhereAction:
    vi.fn<
      typeof import("@/actions/accounts/settings.ts").signOutEverywhereAction
    >(),
}));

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
const WRAPPING_TAB_PASSAGES: readonly string[] = [TIMER_COPY.heading];

function tabRows(): ReturnType<typeof page.getByRole>[] {
  return [
    ...page
      .getByRole("tablist")
      .all()
      .filter(
        (row) =>
          !WRAPPING_TAB_PASSAGES.includes(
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
  theme: Theme,
): Promise<PhoneMeasures> {
  applyTheme(theme);
  await setViewport(viewport);
  const content = await phonePage.render();
  let header: JSX.Element | undefined;
  if (phonePage.path !== undefined) {
    header = await siteHeaderAt(phonePage.path, phonePage.section);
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
    scrollWidth: pagePassageWidth(),
    wideDialogs: measureWideDialogs(),
    targets: await measureTargets(),
    wrappedTabRows: measureWrappedTabRows(),
    pageHeadings,
  };
}

describe("phone pages", () => {
  beforeAll(installThemeFonts);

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
        const phonePages = THEMES.flatMap((theme) =>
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
