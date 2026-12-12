// "use_case_breadcrumbs_in_long_performance" in use-cases/performances.md, in
// Chromium, WebKit and Firefox: the quest page in the site's frame, with an
// active performance several screens long. Client navigation and the browser's
// back and forward buttons replacing the trail are Next.js's, and the
// system tests'.

import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import QuestLayout from "@/app/(workspace)/quests/[questId]/(overview)/layout.tsx";
import { QuestContent } from "@/app/(workspace)/quests/[questId]/(overview)/quest-page.tsx";
import { readLists } from "@/lists/list-store.ts";
import {
  listPerformances,
  readPerformanceMessages,
} from "@/performances/performance-store.ts";
import { listQuestPeople } from "@/quests/membership-store.ts";
import { getQuest } from "@/quests/store.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  settled,
  setViewport,
  waitForCondition,
} from "../../../../../support/stable/browser.ts";
import { named } from "../../../../../support/stable/named.ts";
import { requireTestCondition } from "../../../../../support/test-condition.ts";
import {
  SIGNED_IN_USER,
  signInAs,
} from "../../../../auth/current-user-test-kit.ts";
import { loadCodeHighlighting } from "../../../../components/code-highlighting-test-kit.ts";
import {
  MARKDOWN_REPLY,
  PERFORMANCE,
  sentMessage,
} from "../../../../performances/performance-test-kit.tsx";
import { applyTheme } from "../../../../themes/theme-test-kit.ts";
import { inSiteFrame } from "../../../site-frame-test-kit.tsx";
import { siteHeaderAt } from "../../../site-header-test-kit.tsx";
import { inWorkspace } from "../../../workspace-test-kit.tsx";
import { FOX_QUEST } from "../../page-fixtures.ts";

vi.mock(
  import("@/auth/current-user.ts"),
  () => import("../../../../auth/current-user-test-kit.ts"),
);
vi.mock(import("@/quests/store.ts"), () => ({
  getQuest: vi.fn<typeof import("@/quests/store.ts").getQuest>(),
}));
// The header reads the experience total for feedback after saves.
vi.mock(
  import("@/experience/experience-store.ts"),
  () => import("../../../../experience/experience-store-test-kit.ts"),
);
vi.mock(
  import("next/navigation"),
  () => import("../../../../components/router-test-kit.ts"),
);
// A timer link's trail in the header waits for the request, which a
// browser test has none of.
vi.mock(import("next/server"), () => ({
  connection: (): Promise<void> => Promise.resolve(),
}));

// The screens the case is checked on, and the most the trail band may take
// of each, in CSS px.
const SCREENS = [
  { viewport: LAPTOP_VIEWPORT, bandBudget: 140 },
  { viewport: PHONE_VIEWPORT, bandBudget: 112 },
  { viewport: NARROWEST_VIEWPORT, bandBudget: 112 },
] as const;
// A quest's name that takes the band's heading to two lines on a phone.
const LONG_QUEST_NAME = "One layer up: interface, associativity explorer";
// The Python block that ends each reply, shown once the reply is laid out.
const REPLY_END = "bpy.ops.mesh.bevel(offset=0.1)";
// Three replies fill a laptop's screen several times over.
const EXCHANGES = 3;
const ENTRIES = Array.from({ length: EXCHANGES }, () =>
  sentMessage("Show the saved example", MARKDOWN_REPLY),
);

// The quest page with its page header, as the root layout renders them.
async function questPage(): Promise<React.JSX.Element> {
  const params = Promise.resolve({ questId: FOX_QUEST.id });
  const content = await QuestContent({
    params,
    searchParams: Promise.resolve({}),
  });
  return await inSiteFrame(
    inWorkspace(<QuestLayout params={params}>{content}</QuestLayout>),
    await siteHeaderAt(["quests", FOX_QUEST.id]),
  );
}

// Scrolls the page to its end, again until it stays there, since a reply's
// code blocks may still grow once laid out.
const SCROLL_DEADLINE_MS = 1000;

async function scrollToBottom(): Promise<void> {
  await settled();
  await waitForCondition(
    "The end of the performance",
    () => {
      const { scrollHeight } = document.documentElement;
      window.scrollTo(0, scrollHeight);
      return (
        window.scrollY > 0 &&
        window.scrollY + window.innerHeight >= scrollHeight - 1
      );
    },
    SCROLL_DEADLINE_MS,
  );
}

// Whether nothing is drawn over the centre of element, so a tap there
// reaches it.
function topmostAtCentre(element: Element): boolean {
  const box = boxOfNow(element);
  const topmost = document.elementFromPoint(
    box.left + box.width / 2,
    box.top + box.height / 2,
  );
  return topmost !== null && element.contains(topmost);
}

describe("long performance", () => {
  beforeAll(async () => {
    // Wait for the transcript's renderer before measuring the scroll layout.
    await Promise.all([
      import("@/components/markdown-content.tsx"),
      loadCodeHighlighting("python"),
    ]);
  });

  beforeEach(() => {
    applyTheme("parchment");
    // The root layouts' page and body (src/app/site-document.tsx); the theme kit
    // restores them after each test.
    document.documentElement.classList.add("h-full");
    document.body.classList.add("flex", "min-h-full", "flex-col");
    signInAs(SIGNED_IN_USER);
    vi.mocked(readLists).mockResolvedValue([]);
    vi.mocked(listQuestPeople).mockResolvedValue(undefined);
    vi.mocked(listPerformances).mockResolvedValue([PERFORMANCE]);
    vi.mocked(readPerformanceMessages).mockResolvedValue(ENTRIES);
  });

  afterEach(() => {
    window.scrollTo(0, 0);
    vi.mocked(listPerformances).mockResolvedValue([]);
    vi.mocked(readPerformanceMessages).mockResolvedValue([]);
  });

  describe("use_case_breadcrumbs_in_long_performance", () => {
    describe.each(SCREENS)(
      "at $viewport.width px",
      ({ viewport, bandBudget }) => {
        beforeAll(async () => {
          await setViewport(viewport);
        });

        test.for([FOX_QUEST.name, LONG_QUEST_NAME])(
          "for %s",
          { tags: ["visual-pointer"] },
          async (name) => {
            vi.mocked(getQuest).mockResolvedValue({ ...FOX_QUEST, name });
            await render(await questPage());
            const transcript = page
              .getByRole(...named("region", PERFORMANCE.rite.name))
              .getByRole("list")
              .filter({ hasText: REPLY_END });

            await expect
              .poll(
                () =>
                  transcript
                    .getByRole("listitem")
                    .filter({ hasText: REPLY_END })
                    .elements().length,
              )
              .toBe(EXCHANGES);

            await scrollToBottom();
            const trails = page.getByRole(
              ...named("navigation", SITE_COPY.breadcrumbs),
            );

            expect(trails.elements()).toHaveLength(1);
            await expect.element(trails).toBeInViewport({ ratio: 1 });

            const band = page.getByRole("banner").filter({ has: trails });
            // The quest's name is the page's one heading, in the same band.
            const heading = page.getByRole("heading", { level: 1 });

            expect(heading.elements()).toHaveLength(1);
            await expect.element(heading).toHaveTextContent(name);
            await expect.element(heading).toBeInViewport({ ratio: 1 });
            await expect
              .element(band.getByRole("heading", { level: 1 }))
              .toHaveTextContent(name);

            const bandBox = boxOfNow(band);

            expect(
              bandBox.bottom - Math.max(0, bandBox.top),
              "the trail band stays within its budget",
            ).toBeLessThanOrEqual(bandBudget);

            // The way back to the quests and the composer: each wholly on
            // screen, and in reach.
            const backLink = trails.getByRole(
              ...named("link", QUESTS_COPY.heading),
            );
            const targets = [
              backLink,
              page.getByRole(...named("textbox", PERFORMANCE_COPY.message)),
            ];
            await Promise.all(
              targets.map(async (target) => {
                await expect.element(target).toBeInViewport({ ratio: 1 });
              }),
            );

            expect(
              targets.map((target) => topmostAtCentre(target.element())),
            ).toStrictEqual([true, true]);
            expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
              viewport.width,
            );

            // Jumping to a message shows it below the trail band.
            const first = transcript.element().firstElementChild;
            requireTestCondition(first !== null, "The transcript is empty");
            first.scrollIntoView({ block: "start" });

            expect(boxOfNow(first).top).toBeGreaterThanOrEqual(
              boxOfNow(band).bottom,
            );

            await expect.element(backLink).toHaveAttribute("href", "/quests");
          },
        );
      },
    );
  });
});
