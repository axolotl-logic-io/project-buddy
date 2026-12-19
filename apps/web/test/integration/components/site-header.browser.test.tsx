import { GRIMOIRES, PAGE_TEXT, pageHeaderFixture, pageHeader2Fixture, siteHeaderFixture, sitePanelFixture, siteHeader2Fixture, pageHeader3Fixture } from "../../../stories/fixtures/components/site-header.fixture.tsx";
import { ReadonlyURLSearchParams } from "next/dist/client/components/readonly-url-search-params.js";
import { LIBRARY_COPY } from "@/shared/presentation/copy/library.ts";
// The pinned page header and its site panel in Chromium, WebKit and Firefox.

import type { JSX } from "react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import {
  PageHeader,
} from "@/client/features/site/page-header.tsx";
import { SignedInHeader } from "@/server/views/site/signed-in-header.tsx";
import { TrailBand } from "@/server/views/site/trail-band.tsx";
import type { Breadcrumb } from "@/shared/presentation/breadcrumb.ts";
import { ACTIVITIES_COPY } from "@/shared/presentation/copy/activities.ts";
import { CREDITS_COPY } from "@/shared/presentation/copy/credits.ts";
import { FIGHTS_COPY } from "@/shared/presentation/copy/fights.ts";
import { GRIMOIRE_MEMBERS_COPY } from "@/shared/presentation/copy/grimoire-members.ts";
import { HOME_COPY } from "@/shared/presentation/copy/home.ts";
import { LOGIN_COPY } from "@/shared/presentation/copy/login.ts";
import { PROFILE_COPY } from "@/shared/presentation/copy/profile.ts";
import { QUICK_ADD_COPY } from "@/shared/presentation/copy/quick-add.ts";
import { SETTINGS_COPY } from "@/shared/presentation/copy/settings.ts";
import { SIGNUP_COPY } from "@/shared/presentation/copy/signup.ts";
import { SITE_COPY, SITE_PANEL_COPY } from "@/shared/presentation/copy/site.ts";
import { THEME_COPY } from "@/shared/presentation/copy/theme.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";
import { WORKSPACES_COPY } from "@/shared/presentation/copy/workspaces.ts";
import { THEMES } from "@/shared/presentation/themes/themes.ts";
import {
  SIGNED_IN_USER,
  signInAs,
} from "../auth/current-user-test-kit.ts";
import {
  usePathname,
  useSearchParams,
} from "./router-test-kit.ts";
import {
  installThemeFonts,
  loadFonts,
} from "../themes/theme-fonts-test-kit.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
import { trailContent } from "../../support/parts/header/browser.ts";
import {
  closeButton,
  closePanel,
  openPanel,
  panelButton,
  sitePanel,
} from "../../support/parts/site-panel/browser.ts";
import {
  boxOfNow,
  IPHONE_15_VIEWPORT,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  reduceMotion,
  settled,
  setViewport,
  type ViewportSize,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";

// SignedInHeader reads the session and reports experience gains.
vi.mock(
  import("@/server/writes/experience/experience-store.ts"),
  () =>
    import("../experience/experience-store-test-kit.ts"),
);
vi.mock(
  import("@/server/reads/experience/experience-reads.ts"),
  () =>
    import("../experience/experience-reads-test-kit.ts"),
);
vi.mock(
  import("@/server/auth/current-user.ts"),
  () => import("../auth/current-user-test-kit.ts"),
);

// The height of a button, as --target-size sets it in
// src/app/globals.css.
const BUTTON_HEIGHT_PX = 44;
const MAX_SINGLE_ROW_HEIGHT_PX = 56;

// The site panel's links, in their groups and order, by their names.
const PLACES = [
  HOME_COPY.headerLink,
  LIBRARY_COPY.name,
  ACTIVITIES_COPY.title,
  TIMER_COPY.panelLink,
  FIGHTS_COPY.badlands,
] as const;
const YOU = [PROFILE_COPY.headerLink, SETTINGS_COPY.headerLink] as const;

// The screens the header is checked on.
const SCREENS: readonly { name: string; viewport: ViewportSize }[] = [
  { name: "an iPhone 15", viewport: IPHONE_15_VIEWPORT },
  { name: "the narrowest phone", viewport: NARROWEST_VIEWPORT },
  { name: "a small tablet", viewport: { width: 544, height: 720 } },
  { name: "a tablet", viewport: { width: 800, height: 720 } },
  { name: "a laptop", viewport: LAPTOP_VIEWPORT },
];

function heightOf(target: Locator): number {
  return boxOfNow(target).height;
}

// Where a panel's content ends at its inner edge, inside its border: where
// its close button, the tab the drawer is pulled by, starts, covering that
// border.
function innerEdgeOf(target: Locator): number {
  const panel = target.element();
  return boxOfNow(panel).left + panel.clientLeft + panel.clientWidth;
}

// The names of the links in the panel's list labelled label, in order.
function linkNames(label: string): readonly string[] {
  return page
    .getByRole(...named("list", label))
    .getByRole("link")
    .elements()
    .map((link) => link.textContent);
}

// Stops a clicked link from leaving the test's page.
function stayOnThisPage(event: MouseEvent): void {
  event.preventDefault();
}

// The panel of a signed-in user.
function signedInPanel(): JSX.Element {
  return (
    sitePanelFixture()
  );
}

function renderSignedIn(): ReturnType<typeof render> {
  return render(pageHeaderFixture({ signedInPanel }));
}

// The page under the header, in signedInFrame.

// How far beside the panel, in pixels, a click lands.
const BESIDE = 20;

// The signed-in header over a page, as the root layout renders them.
function signedInFrame(): JSX.Element {
  return (
    siteHeader2Fixture({ signedInPanel })
  );
}

const LONG_NAME_REPEATS = 20;
const LONG_NAME = "Long quest name ".repeat(LONG_NAME_REPEATS);
// Enough lines to scroll the page on any screen.
const PASSAGE_LINES = Array.from({ length: 200 }, (_, line) => `Line ${line}`);


function bannerBounds(): Omit<DOMRectReadOnly, "toJSON"> {
  const { x, y, width, height, top, right, bottom, left } = boxOfNow(
    page.getByRole("banner"),
  );
  return { x, y, width, height, top, right, bottom, left };
}

// The signed-in header with the trail band of items, as the @header slot
// renders it.
function bandedHeader(items: readonly Breadcrumb[]): JSX.Element {
  return (
    pageHeader3Fixture({ signedInPanel, items })
  );
}

function trailNavigation(): Locator {
  return page.getByRole(...named("navigation", SITE_COPY.breadcrumbs));
}

function pageHeading(): Locator {
  return page.getByRole("heading", { level: 1 });
}

vi.mock(
  import("next/navigation"),
  () => import("./router-test-kit.ts"),
);

describe("site header", () => {
  beforeAll(async () => {
    // The layout assertions measure the drawer at rest.
    await reduceMotion();
    installThemeFonts();
  });

  beforeEach(() => {
    applyTheme();
    usePathname.mockReset();
    useSearchParams.mockReset();
  });

  afterEach(async () => {
    await setViewport(LAPTOP_VIEWPORT);
  });

  describe("use_case_use_on_phone", () => {
    describe.each(SCREENS)("the signed-in header on $name", (screen) => {
      test.for(THEMES)(
        "in %s",
        { tags: ["discoverability"] },
        async (theme) => {
          applyTheme(theme);
          await setViewport(screen.viewport);
          await renderSignedIn();

          await expect.element(panelButton()).toBeVisible();
          await expect
            .element(page.getByRole(...named("link", QUICK_ADD_COPY.panelItem)))
            .not.toBeInTheDocument();

          await settled();
          const buttonBox = boxOfNow(panelButton());
          const headerBox = boxOfNow(page.getByRole("banner"));

          expect(buttonBox.height).toBeGreaterThanOrEqual(BUTTON_HEIGHT_PX);
          expect(
            buttonBox.top,
            "the panel's button is inside the header",
          ).toBeGreaterThanOrEqual(headerBox.top);
          expect(buttonBox.bottom).toBeLessThanOrEqual(headerBox.bottom);
          expect(
            buttonBox.right,
            "the panel's button is on the left, where the panel opens",
          ).toBeLessThan(screen.viewport.width / 2);
          expect(
            document.documentElement.scrollWidth,
            "no sideways scroll",
          ).toBeLessThanOrEqual(screen.viewport.width);

          await openPanel();
          const panel = boxOfNow(sitePanel());

          expect(panel.left, "the panel is on the left").toBe(0);

          const closeBox = boxOfNow(closeButton());

          expect(
            [closeBox.left, closeBox.top],
            "the panel's close button is its tab, out past its inner edge, level with its expand button",
          ).toStrictEqual([innerEdgeOf(sitePanel()), buttonBox.top]);
          expect(
            panel.top,
            "the panel opens from the breadcrumb row",
          ).toBeLessThanOrEqual(buttonBox.top);
          expect(panel.right, "the panel ends on the screen").toBeLessThan(
            screen.viewport.width,
          );

          const links = page.getByRole("dialog").getByRole("link").all();

          expect(links).toHaveLength(PLACES.length + YOU.length + 1);
          expect(
            links.filter((link) => heightOf(link) < BUTTON_HEIGHT_PX),
            `every link at least ${BUTTON_HEIGHT_PX} px tall`,
          ).toStrictEqual([]);
        },
      );
    });
  });

  test.each(SCREENS)(
    "opens Quests through the site panel on $name",
    { tags: ["navigation-context"] },
    async (screen) => {
      await setViewport(screen.viewport);
      await renderSignedIn();
      const header = page.getByRole("banner");

      expect(
        header.getByRole(...named("link", LIBRARY_COPY.name)).query(),
      ).toBeNull();

      await openPanel();

      await expect
        .element(sitePanel().getByRole(...named("link", LIBRARY_COPY.name)))
        .toHaveAttribute("href", "/library");

      await closePanel();
    },
  );

  describe("the site panel", () => {
    test("groups Places apart from Profile and Settings, above the appearance choices and Credits", {
      tags: ["discoverability"],
    }, async () => {
      await renderSignedIn();
      await openPanel();

      expect(linkNames(SITE_PANEL_COPY.placesLabel)).toStrictEqual(PLACES);
      expect(linkNames(SITE_PANEL_COPY.youLabel)).toStrictEqual(YOU);
      expect(
        page.getByText(WORKSPACES_COPY.appearance, { exact: true }).elements(),
      ).toHaveLength(0);
      await expect
        .element(page.getByRole(...named("group", THEME_COPY.label)))
        .toBeVisible();
      expect(
        page.getByRole("dialog").getByRole("link").elements().at(-1),
        "Credits ends the panel",
      ).toHaveProperty("textContent", CREDITS_COPY.panelLink);
    });

    test("its links are in the page while it is closed, for the first HTML", {
      tags: ["discoverability"],
    }, async () => {
      await renderSignedIn();

      expect(panelButton().element()).toHaveAttribute("aria-expanded", "false");
      expect(
        page
          .getByRole("link", { includeHidden: true })
          .elements()
          .map((link) => link.textContent),
      ).toStrictEqual(expect.arrayContaining([...PLACES, ...YOU]));
      expect(page.getByRole("dialog").query()).toBeNull();
    });

    test("on a phone, opens as a drawer from the keyboard, and Escape closes it and returns focus to its button", {
      tags: ["keyboard-focus"],
    }, async () => {
      await setViewport(PHONE_VIEWPORT);
      await renderSignedIn();
      panelButton().element().focus();
      await userEvent.keyboard("{Enter}");

      await expect.element(sitePanel()).toBeVisible();
      expect(sitePanel().element().matches(":modal"), "a modal drawer").toBe(
        true,
      );
      expect(closeButton().element()).toHaveAttribute("aria-expanded", "true");
      await expect.element(closeButton()).toHaveFocus();

      await closePanel();

      await expect
        .element(panelButton())
        .toHaveAttribute("aria-expanded", "false");
      expect(panelButton().element()).toHaveFocus();
    });

    test.for([PHONE_VIEWPORT, LAPTOP_VIEWPORT])(
      "its close button closes it and returns focus to its button at $width px",
      {
        tags: ["keyboard-focus"],
      },
      async (viewport) => {
        await setViewport(viewport);
        await renderSignedIn();
        await openPanel();
        await closeButton().click();

        await expect.poll(() => sitePanel().query()).toBeNull();
        await expect.element(panelButton()).toHaveFocus();
        expect(panelButton().element()).toHaveAttribute(
          "aria-expanded",
          "false",
        );
      },
    );

    test.for([PHONE_VIEWPORT, LAPTOP_VIEWPORT])(
      "following its link to the current page closes it at $width px",
      {
        tags: ["navigation-context"],
      },
      async (viewport) => {
        await setViewport(viewport);
        usePathname.mockReturnValue("/library");
        await renderSignedIn();
        await openPanel();
        // Stop the browser's navigation after React handles the click.
        globalThis.addEventListener("click", stayOnThisPage);
        try {
          await sitePanel()
            .getByRole(...named("link", LIBRARY_COPY.name))
            .click();
        } finally {
          globalThis.removeEventListener("click", stayOnThisPage);
        }

        await expect
          .element(panelButton())
          .toHaveAttribute("aria-expanded", "false");
      },
    );

    test.for([PHONE_VIEWPORT, LAPTOP_VIEWPORT])(
      "navigation closes it at $width px",
      {
        tags: ["navigation-context"],
      },
      async (viewport) => {
        await setViewport(viewport);
        usePathname.mockReturnValue("/badlands");
        const screen = await render(signedInFrame());
        await openPanel();

        useSearchParams.mockReturnValue(
          new ReadonlyURLSearchParams("quest=example"),
        );
        await screen.rerender(signedInFrame());

        await expect
          .element(panelButton())
          .toHaveAttribute("aria-expanded", "false");

        await openPanel();
        usePathname.mockReturnValue("/library");
        await screen.rerender(signedInFrame());

        await expect
          .element(panelButton())
          .toHaveAttribute("aria-expanded", "false");

        usePathname.mockReturnValue("/badlands");
        await screen.rerender(signedInFrame());

        await expect
          .element(panelButton())
          .toHaveAttribute("aria-expanded", "false");

        await openPanel();

        await screen.unmount();
        await render(signedInFrame());

        await expect
          .element(panelButton())
          .toHaveAttribute("aria-expanded", "false");
      },
    );

    test("on a wide screen, the breadcrumbs keep the room of a panel closed by its link until that page shows", {
      tags: ["navigation-context"],
    }, async () => {
      await setViewport(LAPTOP_VIEWPORT);
      usePathname.mockReturnValue("/badlands");
      function framed(label: string): JSX.Element {
        return (
          <PageHeader
            panel={signedInPanel()}
            trail={<TrailBand items={[{ label }]} />}
          />
        );
      }
      const screen = await render(framed(FIGHTS_COPY.badlands));
      await openPanel();
      // Where the breadcrumbs start, past the docked panel or not.
      function trailStart(): string {
        const trail = trailContent();
        if (trail === null) {
          return "";
        }
        return getComputedStyle(trail).marginInlineStart;
      }
      const docked = trailStart();
      globalThis.addEventListener("click", stayOnThisPage);
      try {
        await sitePanel()
          .getByRole(...named("link", LIBRARY_COPY.name))
          .click();
      } finally {
        globalThis.removeEventListener("click", stayOnThisPage);
      }

      await expect
        .element(panelButton())
        .toHaveAttribute("aria-expanded", "false");
      expect(trailStart(), "the breadcrumbs stay put").toBe(docked);

      usePathname.mockReturnValue("/library");
      await screen.rerender(framed(LIBRARY_COPY.name));

      await expect.poll(trailStart).not.toBe(docked);
    });

    test.for([PHONE_VIEWPORT, LAPTOP_VIEWPORT])(
      "following its link to another page closes it at once at $width px",
      {
        tags: ["navigation-context"],
      },
      async (viewport) => {
        await setViewport(viewport);
        usePathname.mockReturnValue("/badlands");
        await renderSignedIn();
        await openPanel();
        globalThis.addEventListener("click", stayOnThisPage);
        try {
          await sitePanel()
            .getByRole(...named("link", LIBRARY_COPY.name))
            .click();
        } finally {
          globalThis.removeEventListener("click", stayOnThisPage);
        }

        await expect
          .element(panelButton())
          .toHaveAttribute("aria-expanded", "false");
      },
    );

    test.for([PHONE_VIEWPORT, LAPTOP_VIEWPORT])(
      "a click beside it closes it at $width px",
      {
        tags: ["visual-pointer"],
      },
      async (viewport) => {
        await setViewport(viewport);
        await renderSignedIn();
        await openPanel();
        const panel = boxOfNow(sitePanel());
        // The page lies under the drawer's backdrop, so the click is forced.
        await userEvent.click(page.elementLocator(document.documentElement), {
          force: true,
          position: { x: panel.right + BESIDE, y: panel.top + BESIDE },
        });

        await expect
          .element(panelButton())
          .toHaveAttribute("aria-expanded", "false");
      },
    );

    test("leaves the page beside its drawer undimmed", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(PHONE_VIEWPORT);
      await renderSignedIn();
      await openPanel();
      const dialog = sitePanel().element();

      expect(getComputedStyle(dialog, "::backdrop").backgroundColor).toBe(
        "rgba(0, 0, 0, 0)",
      );
    });

    test("on a wide screen, docks over the page, which keeps its size and flow", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(LAPTOP_VIEWPORT);
      await render(signedInFrame());
      // Where the page's content starts, and how wide it is.
      function pageBox(): { readonly left: number; readonly width: number } {
        const { left, width } = boxOfNow(page.getByText(PAGE_TEXT));
        return { left, width };
      }
      await settled();
      const closedBox = pageBox();
      await openPanel();

      expect(
        sitePanel().element().matches(":modal"),
        "the page beside it stays in reach",
      ).toBe(false);
      await expect.element(closeButton()).toHaveFocus();

      await settled();
      const panel = boxOfNow(sitePanel());

      expect(pageBox(), "the page stays where it was").toStrictEqual(closedBox);
      expect(
        panel.right,
        "the panel lies over the page's left edge",
      ).toBeGreaterThan(closedBox.left);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        LAPTOP_VIEWPORT.width,
      );
    });

    test("offers a visitor the Timer, account links, appearance choices and Credits", {
      tags: ["discoverability"],
    }, async () => {
      await render(pageHeader2Fixture());
      await openPanel();

      expect(
        linkNames(SITE_PANEL_COPY.placesLabel),
        "a visitor sees only the places anyone may open",
      ).toStrictEqual([TIMER_COPY.panelLink]);
      expect(linkNames(SITE_PANEL_COPY.youLabel)).toStrictEqual([
        LOGIN_COPY.signUpLink,
        SIGNUP_COPY.signInLink,
      ]);

      const account = sitePanel().getByRole(
        ...named("list", SITE_PANEL_COPY.youLabel),
      );

      await expect
        .element(account.getByRole(...named("link", LOGIN_COPY.signUpLink)))
        .toHaveAttribute("href", "/signup");
      await expect
        .element(account.getByRole(...named("link", SIGNUP_COPY.signInLink)))
        .toHaveAttribute("href", "/login");
      await expect
        .element(
          page
            .getByRole("dialog")
            .getByRole(...named("link", TIMER_COPY.panelLink)),
        )
        .toHaveAttribute("href", "/timer");

      await expect
        .element(
          page
            .getByRole("dialog")
            .getByRole(...named("link", CREDITS_COPY.panelLink)),
        )
        .toHaveAttribute("href", "/credits");
      await expect
        .element(page.getByRole(...named("group", THEME_COPY.label)))
        .toBeVisible();
    });
  });

  describe("the trail band", () => {
    test.each(
      [NARROWEST_VIEWPORT, IPHONE_15_VIEWPORT, LAPTOP_VIEWPORT].flatMap(
        (viewport) => THEMES.map((theme) => ({ viewport, theme })),
      ),
    )(
      "keeps the main origin and header footprint from Quests to Settings at $viewport.width px in $theme",
      { tags: ["visual-pointer"] },
      async ({ viewport, theme }) => {
        applyTheme(theme);
        signInAs(SIGNED_IN_USER);
        await setViewport(viewport);
        async function location(quests: boolean): Promise<JSX.Element> {
          let trail: readonly Breadcrumb[] = [{ label: LIBRARY_COPY.name }];
          if (!quests) {
            trail = [GRIMOIRES, { label: SETTINGS_COPY.heading }];
          }
          return (
            <>
              {await SignedInHeader({ breadcrumbs: trail })}
              <main />
            </>
          );
        }
        const screen = await render(await location(true));
        await loadFonts();

        await expect
          .element(pageHeading())
          .toHaveTextContent(LIBRARY_COPY.name);
        expect(
          page
            .getByRole("banner")
            .getByRole("heading", { level: 1 })
            .elements(),
          "Quests' one heading is the band's",
        ).toHaveLength(1);
        await expect.element(trailNavigation()).not.toBeInTheDocument();

        const before = bannerBounds();
        const main = page.getByRole("main").element();
        const origin = boxOfNow(main).y;

        expect(before.top).toBe(0);
        expect(origin).toBeLessThanOrEqual(MAX_SINGLE_ROW_HEIGHT_PX);
        await expect
          .element(page.getByRole(...named("link", SITE_COPY.name)))
          .not.toBeInTheDocument();

        await screen.rerender(await location(false));

        await expect
          .element(pageHeading())
          .toHaveTextContent(SETTINGS_COPY.heading);
        expect(bannerBounds()).toStrictEqual(before);
        expect(boxOfNow(main).y).toBe(origin);
        await expect
          .element(
            trailNavigation().getByRole(...named("link", LIBRARY_COPY.name)),
          )
          .toHaveAttribute("href", "/library");

        await openPanel();
        await closePanel();
        await screen.rerender(await location(true));
        await settled();

        expect(boxOfNow(main).y).toBe(origin);
        expect(bannerBounds()).toStrictEqual(before);
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          viewport.width,
        );
      },
    );

    test("leads the parent links into the page's one heading", {
      tags: ["discoverability"],
    }, async () => {
      applyTheme();
      await setViewport(LAPTOP_VIEWPORT);
      await render(
        bandedHeader([
          GRIMOIRES,
          { label: "Our quest", href: "/grimoires/quest" },
          { label: "Members" },
        ]),
      );
      await loadFonts();
      const links = trailNavigation().getByRole("link").all();

      expect(links.map((link) => link.element().textContent)).toStrictEqual([
        LIBRARY_COPY.name,
        "Our quest",
      ]);
      await expect
        .element(pageHeading())
        .toHaveTextContent(GRIMOIRE_MEMBERS_COPY.heading);
      expect(
        page.getByRole("heading", { level: 1 }).elements(),
        "one heading",
      ).toHaveLength(1);

      const heading = boxOfNow(pageHeading());

      expect(
        boxOfNow(panelButton()).top,
        "the panel's button is alongside the breadcrumb heading",
      ).toBeLessThanOrEqual(heading.bottom);
      expect(boxOfNow(panelButton()).bottom).toBeGreaterThanOrEqual(
        heading.top,
      );

      for (const link of links) {
        const bounds = boxOfNow(link);

        expect(bounds.right, "parents lead into the heading").toBeLessThan(
          heading.left,
        );
        expect(
          Math.abs(bounds.bottom - heading.bottom),
          "on the heading's line",
        ).toBeLessThan(heading.height);
      }
    });

    test("stays pinned while the page scrolls", {
      tags: ["visual-pointer"],
    }, async () => {
      applyTheme();
      await setViewport(IPHONE_15_VIEWPORT);
      await render(
        siteHeaderFixture({ bandedHeader, LONG_NAME, PASSAGE_LINES }),
      );
      await loadFonts();
      window.scrollTo(0, window.innerHeight);

      await expect
        .poll(() => boxOfNow(pageHeading()).top)
        .toBeGreaterThanOrEqual(0);
      await expect.element(pageHeading()).toBeInViewport({ ratio: 1 });
      await expect
        .element(
          trailNavigation().getByRole(...named("link", LIBRARY_COPY.name)),
        )
        .toBeInViewport({ ratio: 1 });
      // The panel's expand button stays pinned with the breadcrumbs.
      await expect.element(panelButton()).toBeInViewport({ ratio: 1 });

      await settled();
      const expandBounds = boxOfNow(panelButton());
      panelButton().element().focus({ preventScroll: true });
      await userEvent.keyboard("{Enter}");

      await expect.element(sitePanel()).toBeVisible();

      await settled(sitePanel().element(), "The site panel");
      const closeBounds = boxOfNow(closeButton());

      expect([closeBounds.left, closeBounds.top]).toStrictEqual([
        innerEdgeOf(sitePanel()),
        expandBounds.top,
      ]);

      await closePanel();
      window.scrollTo(0, 0);
    });

    test.for(THEMES)(
      "long names shorten the parents, keep the heading's words and fit 320 px in %s",
      {
        tags: ["visual-pointer"],
      },
      async (theme) => {
        applyTheme(theme);
        await setViewport(NARROWEST_VIEWPORT);
        const screen = await render(
          bandedHeader([
            GRIMOIRES,
            { label: LONG_NAME, href: "/grimoires/quest" },
            { label: "Members" },
          ]),
        );
        await loadFonts();

        await expect.element(trailNavigation()).toBeVisible();
        await expect
          .element(
            trailNavigation().getByRole(...named("link", LIBRARY_COPY.name)),
          )
          .not.toBeInTheDocument();

        const parent = trailNavigation().getByRole(...named("link", LONG_NAME));

        expect(
          getComputedStyle(parent.element()).textOverflow,
          "the shortened parent ends in an ellipsis",
        ).toBe("ellipsis");
        expect(parent.element().scrollWidth).toBeGreaterThan(
          parent.element().clientWidth,
        );

        parent.element().focus();

        await expect.element(parent).toHaveFocus();

        const bounds = boxOfNow(parent);

        expect(bounds.width).toBeGreaterThanOrEqual(BUTTON_HEIGHT_PX);
        expect(bounds.height).toBeGreaterThanOrEqual(BUTTON_HEIGHT_PX);
        await expect
          .element(pageHeading())
          .toHaveTextContent(GRIMOIRE_MEMBERS_COPY.heading);
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          NARROWEST_VIEWPORT.width,
        );
        await expect.element(panelButton()).toBeVisible();

        await screen.rerender(bandedHeader([GRIMOIRES, { label: LONG_NAME }]));

        await expect
          .element(
            trailNavigation().getByRole(...named("link", LIBRARY_COPY.name)),
          )
          .toBeVisible();

        const heading = pageHeading().element();

        expect(heading, "the heading keeps its words").toHaveProperty(
          "textContent",
          LONG_NAME,
        );

        const lineHeight = Number.parseFloat(
          getComputedStyle(heading).lineHeight,
        );

        expect(
          boxOfNow(heading).height,
          "on at most two lines",
        ).toBeLessThanOrEqual(lineHeight * 2 + 1);
        expect(
          boxOfNow(heading).width,
          "the heading takes the room the parents give up",
        ).toBeGreaterThan(NARROWEST_VIEWPORT.width / 2);
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          NARROWEST_VIEWPORT.width,
        );

        await screen.rerender(pageHeader2Fixture());

        await expect.element(trailNavigation()).not.toBeInTheDocument();
        await expect.element(pageHeading()).not.toBeInTheDocument();
      },
    );

    test("keeps the Quests link in deeper trails wider than a phone", {
      tags: ["discoverability"],
    }, async () => {
      await setViewport({ width: 544, height: 720 });
      await render(
        bandedHeader([
          GRIMOIRES,
          { label: "Our quest", href: "/grimoires/quest" },
          { label: "Members" },
        ]),
      );

      await expect
        .element(
          trailNavigation().getByRole(...named("link", LIBRARY_COPY.name)),
        )
        .toBeVisible();
    });
  });
});
