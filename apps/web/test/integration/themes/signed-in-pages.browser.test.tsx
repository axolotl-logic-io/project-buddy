import { grimoireLayoutFixture } from "../../../stories/fixtures/themes/signed-in-pages.fixture.tsx";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import GrimoirePage from "@/app/grimoires/[grimoireId]/page.tsx";
import type { getGrimoire } from "@/server/reads/grimoires/grimoire-reads.ts";
import type { listGrimoires } from "@/server/writes/grimoires/store.ts";
import { THEMES } from "@/shared/presentation/themes/themes.ts";
import {
  SIGNED_IN_USER,
  signInAs,
} from "../auth/current-user-test-kit.ts";
import {
  installThemeFonts,
  loadFonts,
} from "./theme-fonts-test-kit.ts";
import { applyTheme } from "./theme-test-kit.ts";
import { grimoirePanel } from "../../support/parts/grimoire-panel/browser.ts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { FOX_GRIMOIRE } from "../../../stories/fixtures/app/grimoire-pages.fixture.ts";

// The header reads the experience total for feedback after saves.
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
// The header slot reads the balance and resolves the trail's names.

const stores = vi.hoisted(() => ({
  quests: {
    getGrimoire: vi.fn<typeof getGrimoire>(),
    listGrimoires: vi.fn<typeof listGrimoires>(),
  },
}));
vi.mock(import("@/server/reads/grimoires/grimoire-reads.ts"), () => ({
  getGrimoire: stores.quests.getGrimoire,
}));
vi.mock(import("@/server/writes/grimoires/store.ts"), () => ({
  listGrimoires: stores.quests.listGrimoires,
}));
// The quest page uses the App Router.
vi.mock(
  import("next/navigation"),
  () => import("../components/router-test-kit.ts"),
);
// A timer link's trail in the header waits for the request, which a
// browser test has none of.
vi.mock(import("next/server"), () => ({
  connection: (): Promise<void> => Promise.resolve(),
}));

// The pages' forms post to Server Actions, which these tests never run.

// A long quest name, which the trail band's heading wraps.
const LONG_NAME = "Hangar door panel with hazard stripe rim and rivets";


// Renders the page of a quest named name, in its layout.
async function renderGrimoire(name: string): Promise<void> {
  stores.quests.getGrimoire.mockResolvedValue({ ...FOX_GRIMOIRE, name });
  stores.quests.listGrimoires.mockResolvedValue([{ ...FOX_GRIMOIRE, name }]);
  const params = Promise.resolve({ grimoireId: FOX_GRIMOIRE.id });
  const content = await GrimoirePage({
    params,
    searchParams: Promise.resolve({}),
  });
  await render(
    await grimoireLayoutFixture(content),
  );
}

// Opens the page of a quest with a long name and returns whether its
// section controls share the breadcrumb row.
async function sectionsAlongsideLongName(): Promise<boolean> {
  await renderGrimoire(LONG_NAME);
  await loadFonts();
  window.scrollTo(0, 0);
  const heading = page.getByRole(...named("heading", LONG_NAME, { level: 1 }));
  const toggle = grimoirePanel.trigger();
  const header = page.getByRole("banner");
  const sectionBounds = boxOfNow(toggle);
  return (
    sectionBounds.top >= boxOfNow(header).top &&
    sectionBounds.top <= boxOfNow(heading).bottom
  );
}

describe("signed in pages", () => {
  beforeAll(installThemeFonts);

  beforeEach(async () => {
    document.documentElement.classList.add("h-full");
    document.body.classList.add("flex", "min-h-full", "flex-col");
    signInAs(SIGNED_IN_USER);
    await setViewport(LAPTOP_VIEWPORT);
  });

  // One set of tests per theme, under the use case's slug.
  describe("use_case_choose_theme", () => {
    describe.each(THEMES)("the %s theme, signed in", (id) => {
      beforeEach(() => {
        applyTheme(id);
      });

      test("a long quest title keeps the quest panel on the breadcrumb row at 1280 px", {
        tags: ["visual-pointer"],
      }, async () => {
        await expect(sectionsAlongsideLongName()).resolves.toBe(true);
      });
    });
  });
});
