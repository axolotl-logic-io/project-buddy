import { readLibraryPins } from "@/server/reads/library/library-pin-reads.ts";
// Every page of the site, as the phone checks render it
// (phone-pages.touch.browser.test.tsx): each page's components, from fixed
// data, in the site's frame. A new page gets an entry in
// PHONE_PAGES. The test file mocks the stores and actions these pages read,
// and current-user.ts with current-user-test-kit.ts, so each entry sets the
// stores' answers through vi.mocked and signs in or out.

import type { JSX } from "react";
import { vi } from "vitest";
import { page } from "vitest/browser";
import EditActivityPage from "@/app/activities/[id]/edit/page.tsx";
import NewActivityPage from "@/app/activities/new/page.tsx";
import ActivitySchedulePage from "@/app/activities/page.tsx";
import BadlandsPage from "@/app/badlands/page.tsx";
import CreditsPage from "@/app/credits/page.tsx";
import GrimoirePage from "@/app/grimoires/[grimoireId]/page.tsx";
import LibraryPage from "@/app/library/page.tsx";
import SignInLinkPage from "@/app/login/link/page.tsx";
import SignInPage from "@/app/login/page.tsx";
import HomePage from "@/app/page.tsx";
import ProfilePage from "@/app/profile/page.tsx";
import SettingsPage from "@/app/settings/page.tsx";
import SignUpPage from "@/app/signup/page.tsx";
import FixedTimerPage from "@/app/timer/[work]/[break]/[start]/page.tsx";
import TimerPage from "@/app/timer/page.tsx";
import TimerSetupPage from "@/app/timer/setup/page.tsx";
import { SharedTimer } from "@/client/features/timer/shared-timer.tsx";
import { readSignInLinkUser } from "@/server/reads/accounts/sign-in-link-reads.ts";
import {
  readActivityChoices,
  readActivityHeader,
  readActivitySchedule,
  readTodayActivities,
} from "@/server/reads/activities/activity-reads.ts";
import {
  readEssayExport,
  readEssayOutline,
  readParagraphEditor,
} from "@/server/reads/essays/essay-reads.ts";
import { readGrimoireEntries } from "@/server/reads/grimoires/grimoire-index-store.ts";
import { getGrimoire } from "@/server/reads/grimoires/grimoire-reads.ts";
import { listGrimoirePeople } from "@/server/reads/grimoires/membership-reads.ts";
import { readActivityNow } from "@/server/reads/health/health-store.ts";
import {
  readComingUp,
  readPropheciesPassages,
} from "@/server/reads/passages/date-store.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { readStreakTaskPassages } from "@/server/reads/streaks/streak-add-store.ts";
import { readStreakGrimoires } from "@/server/reads/streaks/streak-reads.ts";
import { readSharedTimer } from "@/server/reads/timer/current-timer-reads.ts";
import { listGrimoires } from "@/server/writes/grimoires/store.ts";
import type { GrimoirePeople } from "@/shared/contracts/grimoires/membership.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import { NODE_ID } from "@/shared/domain/essays/outline.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import {
  GRIMOIRE_COPY,
  NEW_GRIMOIRE_COPY,
} from "@/shared/presentation/copy/grimoires.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";
import { FOX_GRIMOIRE } from "../../../stories/fixtures/app/grimoire-pages.fixture.ts";
import { LINK_USER } from "../../../stories/fixtures/app/phone-pages.fixture.ts";
import { STREAK_GRIMOIRE } from "../../../stories/fixtures/components/streak-grimoire.fixture.ts";
import { grimoireIdFixture, userIdFixture } from "../../support/id-fixtures.ts";
import { grimoirePanel } from "../../support/parts/grimoire-panel/browser.ts";
import { named } from "../../support/stable/named.ts";
import {
  SIGNED_IN_USER,
  signInAs,
  signOut,
} from "../auth/current-user-test-kit.ts";
import { mockGrimoireOverview } from "../grimoires/grimoire-overview-fixtures.ts";
import { MABEL_ACTIVITY } from "../health/health-store-test-kit.ts";

// One page as the phone checks render it.

interface PhonePage {
  readonly wrappedTabRowsAt320?: readonly string[];
  readonly name: string;
  // Sets the page's data, signs in or out, and returns its content.
  readonly render: () => Promise<JSX.Element>;
  // The page's path, which the header slot builds its trail band from, for
  // a signed-in page with a place in the site.
  readonly path?: readonly string[];
  readonly section?: string;
  // The names of buttons laid out only once on screen, which the check
  // waits for and then checks it measured.
  readonly laidOutWhenShown?: readonly string[];
  // Opens what the page shows only on request, such as a dialog, once the
  // page has loaded and before the check measures it.
  readonly open?: () => Promise<void>;
}

// A sign-in link's token, in the shape links have.
const LONG_GRIMOIRE_NAME_REPEATS = 40;
const LONG_GRIMOIRE_NAME = "Unbroken".repeat(LONG_GRIMOIRE_NAME_REPEATS);
const LINK_TOKEN = "Ab3_-Ab3_-Ab3_-Ab3_-Ab3_-Ab3_-Ab3_-Ab3_-Ab3";
const NO_PARAMS: Promise<Record<string, never>> = Promise.resolve({});
const GRIMOIRE_PARAMS = Promise.resolve({ grimoireId: FOX_GRIMOIRE.id });
// The quest's people, with a member and an invitation whose names run long.
const GRIMOIRE_PEOPLE: GrimoirePeople = {
  owner: { id: SIGNED_IN_USER.id, displayName: "Morgan" },
  members: [
    {
      id: userIdFixture(),
      displayName: "Raewyn".repeat(LONG_GRIMOIRE_NAME_REPEATS),
      joinedAt: new Date("2026-11-01T09:00:00Z"),
    },
  ],
  invited: [
    {
      id: userIdFixture(),
      displayName: "ash@example.test",
      invitedAt: new Date("2026-11-02T09:00:00Z"),
    },
  ],
};
const GRIMOIRES_PATH = ["library"] as const;
const QUEST_PATH = ["grimoires", FOX_GRIMOIRE.id] as const;

// A page signed out, as a visitor sees it.
function signedOut(content: () => JSX.Element): () => Promise<JSX.Element> {
  return (): Promise<JSX.Element> => {
    signOut();
    return Promise.resolve(content());
  };
}

// A sign-in link's page, for a link that readSignInLinkUser finds or not.
function linkPage(
  user: typeof LINK_USER | undefined,
): () => Promise<JSX.Element> {
  return async (): Promise<JSX.Element> => {
    signOut();
    vi.mocked(readSignInLinkUser).mockResolvedValue(user);
    return await SignInLinkPage({
      params: NO_PARAMS,
      searchParams: Promise.resolve({ token: LINK_TOKEN }),
    });
  };
}

// A signed-in page with its test data.
function signedInPage(
  setUp: () => void,
  content: () => JSX.Element | Promise<JSX.Element>,
): () => Promise<JSX.Element> {
  return async (): Promise<JSX.Element> => {
    signInAs(SIGNED_IN_USER);
    setUp();
    return await content();
  };
}

// Leaves the stores as they are.
function noData(): void {
  // Nothing to set up.
}

// The Quests page, with Life, pinned, renamed to a long name, and one
// shared quest under a long name.
const grimoiresPage = signedInPage(
  () => {
    vi.mocked(readLibraryPins).mockResolvedValue([]);
    vi.mocked(readGrimoireEntries).mockResolvedValue([
      {
        quest: {
          ...FOX_GRIMOIRE,
          id: grimoireIdFixture(),
          name: LONG_GRIMOIRE_NAME,
          life: true,
        },
        lastActive: FOX_GRIMOIRE.createdAt,
        openTasks: 3,
        passageCount: 3,
      },
      {
        quest: {
          ...FOX_GRIMOIRE,
          name: LONG_GRIMOIRE_NAME,
          sharing: { kind: "joined", owner: "Rowan Hollingsworth-Abernathy" },
        },
        lastActive: FOX_GRIMOIRE.createdAt,
        openTasks: 12,
        passageCount: 2,
      },
    ]);
  },
  () => LibraryPage({ params: NO_PARAMS, searchParams: NO_PARAMS }),
);

// A quest's page, as its owner sees it.
function grimoirePageFor(
  section = "overview",
  {
    setup = noData,
    paragraph,
    exporting,
  }: {
    readonly setup?: () => void;
    readonly paragraph?: string;
    readonly exporting?: string;
  } = {},
): () => Promise<JSX.Element> {
  return signedInPage(
    () => {
      vi.mocked(getGrimoire).mockResolvedValue({
        ...FOX_GRIMOIRE,
        name: LONG_GRIMOIRE_NAME,
      });
      vi.mocked(listGrimoires).mockResolvedValue([FOX_GRIMOIRE]);
      vi.mocked(listGrimoirePeople).mockResolvedValue(GRIMOIRE_PEOPLE);
      vi.mocked(readActivityNow).mockResolvedValue({
        ...MABEL_ACTIVITY,
      });
      mockGrimoireOverview();
      setup();
    },
    () =>
      GrimoirePage({
        params: GRIMOIRE_PARAMS,
        searchParams: Promise.resolve({
          section,
          paragraph,
          export: exporting,
        }),
      }),
  );
}

const grimoirePage = grimoirePageFor();

const ESSAY: Passage = {
  id: PASSAGE_ID.parse(crypto.randomUUID()),
  type: "essay",
  name: LONG_GRIMOIRE_NAME,
  position: 0,
  version: 0,
};

const PARAGRAPH = NODE_ID.parse(crypto.randomUUID());

const ACTIVITY_DAY = "2026-12-18";
const FRIDAY = 5;
const PHONE_ACTIVITY = {
  id: "writing",
  name: "Writing block",
  start: "2026-12-01",
  end: "2027-01-31",
  days: [FRIDAY],
  color: 0,
  passageIds: ["draft"],
  taskIds: ["outline"],
} as const;

function activityData(): void {
  vi.mocked(readActivitySchedule).mockResolvedValue({
    today: ACTIVITY_DAY,
    activities: [
      {
        ...PHONE_ACTIVITY,
        days: [...PHONE_ACTIVITY.days],
        passageIds: [...PHONE_ACTIVITY.passageIds],
        taskIds: [...PHONE_ACTIVITY.taskIds],
      },
    ],
  });
  vi.mocked(readActivityHeader).mockResolvedValue({
    name: PHONE_ACTIVITY.name,
    color: PHONE_ACTIVITY.color,
  });
  vi.mocked(readActivityChoices).mockResolvedValue([
    {
      id: "draft",
      name: "Essay draft",
      grimoire: "Writing desk",
      tasks: [{ id: "outline", text: "Outline the next section" }],
    },
  ]);
}

const PHONE_PAGES: readonly PhonePage[] = [
  {
    name: "activity schedule",
    path: ["activities"],
    render: signedInPage(activityData, ActivitySchedulePage),
  },
  {
    name: "new activity",
    path: ["activities", "new"],
    render: signedInPage(activityData, NewActivityPage),
  },
  {
    name: "edit activity",
    path: ["activities", PHONE_ACTIVITY.id, "edit"],
    render: signedInPage(activityData, () =>
      EditActivityPage({ params: Promise.resolve({ id: PHONE_ACTIVITY.id }) }),
    ),
  },
  {
    name: "Home, with a quest's streaks and dates coming up",
    path: [],
    render: signedInPage(
      () => {
        activityData();
        vi.mocked(readTodayActivities).mockResolvedValue({
          today: "2026-12-18",
          activities: [
            {
              id: PHONE_ACTIVITY.id,
              name: PHONE_ACTIVITY.name,
              color: PHONE_ACTIVITY.color,
              tasks: [
                {
                  id: "6a1d4f8b-2c5e-4a9d-8b3f-7e0c2d5a9b4e",
                  text: "Outline the next section",
                  checkedOff: false,
                  passage: "Essay draft",
                  grimoire: LONG_GRIMOIRE_NAME,
                  questId: STREAK_GRIMOIRE.quest.id,
                  listId: "8c3e6a0d-4f7b-4c1e-9d5a-2b8f4e6c0a3d",
                },
              ],
            },
          ],
        });
        vi.mocked(readComingUp).mockResolvedValue([
          {
            id: SPELL_ID.parse("6a1d4f8b-2c5e-4a9d-8b3f-7e0c2d5a9b4e"),
            listId: PASSAGE_ID.parse("8c3e6a0d-4f7b-4c1e-9d5a-2b8f4e6c0a3d"),
            text: LONG_GRIMOIRE_NAME,
            day: "2026-12-03",
            today: "2026-11-30",
            quest: { ...STREAK_GRIMOIRE.quest, name: LONG_GRIMOIRE_NAME },
          },
        ]);
        vi.mocked(readStreakTaskPassages).mockResolvedValue({
          choices: [],
          defaults: {},
        });
        vi.mocked(readPropheciesPassages).mockResolvedValue({
          choices: [],
          defaultPassage: undefined,
        });
        vi.mocked(readStreakGrimoires).mockResolvedValue([
          {
            ...STREAK_GRIMOIRE,
            quest: { ...STREAK_GRIMOIRE.quest, name: LONG_GRIMOIRE_NAME },
          },
        ]);
      },
      () => HomePage(),
    ),
  },
  {
    name: "the Badlands, with monsters within reach",
    path: ["badlands"],
    render: signedInPage(
      () => {
        vi.mocked(readActivityNow).mockResolvedValue({
          ...MABEL_ACTIVITY,
          fight: undefined,
          atStake: [],
        });
      },
      () => BadlandsPage(),
    ),
  },
  { name: "the Credits page", render: signedOut(CreditsPage) },
  { name: "the sign-in page", render: signedOut(SignInPage) },
  { name: "the sign-up page", render: signedOut(SignUpPage) },
  { name: "a sign-in link's page", render: linkPage(LINK_USER) },
  { name: "an expired sign-in link's page", render: linkPage(undefined) },
  { name: "the Library", path: GRIMOIRES_PATH, render: grimoiresPage },
  {
    name: "the Template step of New quest",
    path: GRIMOIRES_PATH,
    render: grimoiresPage,
    open: async (): Promise<void> => {
      await page.getByRole(...named("button", NEW_GRIMOIRE_COPY.open)).click();
      await page
        .getByRole(...named("dialog", NEW_GRIMOIRE_COPY.title))
        .findElement();
    },
  },
  {
    name: "the Details step of New quest",
    path: GRIMOIRES_PATH,
    render: grimoiresPage,
    open: async (): Promise<void> => {
      await page.getByRole(...named("button", NEW_GRIMOIRE_COPY.open)).click();
      await page
        .getByRole(...named("dialog", NEW_GRIMOIRE_COPY.title))
        .getByRole(...named("button", NEW_GRIMOIRE_COPY.next))
        .click();
    },
  },
  { name: "a quest", path: QUEST_PATH, render: grimoirePage },
  {
    name: "an essay with an outline",
    path: QUEST_PATH,
    section: ESSAY.id,
    render: grimoirePageFor(ESSAY.id, {
      setup: () => {
        vi.mocked(readPassages).mockResolvedValue([ESSAY]);
        vi.mocked(readEssayOutline).mockResolvedValue({
          nodes: [
            {
              id: NODE_ID.parse(crypto.randomUUID()),
              parentId: null,
              kind: "section",
              name: LONG_GRIMOIRE_NAME,
            },
          ],
          lastEdited: undefined,
          wordGoal: 2000,
        });
      },
    }),
  },
  {
    name: "an essay's paragraph editor",
    path: QUEST_PATH,
    section: ESSAY.id,
    render: grimoirePageFor(ESSAY.id, {
      setup: () => {
        vi.mocked(readPassages).mockResolvedValue([ESSAY]);
        const current = {
          id: PARAGRAPH,
          section: LONG_GRIMOIRE_NAME,
          text: LONG_GRIMOIRE_NAME,
          version: 0,
          citations: [],
        };
        vi.mocked(readParagraphEditor).mockResolvedValue({
          paragraphs: [current],
          current,
          index: 0,
          section: current.section,
          sectionId: null,
          sections: [],
          canJoin: false,
          collections: [],
        });
      },
      paragraph: PARAGRAPH,
    }),
  },
  {
    name: "an essay's Export page",
    path: QUEST_PATH,
    section: ESSAY.id,
    render: grimoirePageFor(ESSAY.id, {
      setup: () => {
        vi.mocked(readPassages).mockResolvedValue([ESSAY]);
        vi.mocked(readEssayExport).mockResolvedValue({
          title: LONG_GRIMOIRE_NAME,
          body: [
            { id: PARAGRAPH, kind: "paragraph", text: LONG_GRIMOIRE_NAME },
          ],
          omitted: [LONG_GRIMOIRE_NAME],
          worksCited: [],
        });
      },
      exporting: "1",
    }),
  },
  {
    name: "a quest with its panel open",
    path: QUEST_PATH,
    render: grimoirePage,
    open: async (): Promise<void> => {
      await grimoirePanel.open();
      await page.getByRole(...named("button", TIMER_COPY.start)).click();
    },
  },
  {
    name: "a quest's Members",
    path: QUEST_PATH,
    section: "members",
    render: grimoirePageFor("members"),
  },
  {
    name: "a quest with its title editor open",
    path: QUEST_PATH,
    render: grimoirePage,
    open: async (): Promise<void> => {
      await page.getByRole(...named("button", GRIMOIRE_COPY.settings)).click();
      await page
        .getByRole(...named("textbox", GRIMOIRE_COPY.titleLabel))
        .findElement();
    },
  },
  {
    name: "the Timer before the first start",
    path: ["timer"],
    render: signedInPage(() => {
      vi.mocked(readSharedTimer).mockResolvedValue(null);
    }, TimerPage),
  },
  {
    name: "the Timer's setup",
    path: ["timer", "setup"],
    render: signedInPage(noData, TimerSetupPage),
  },
  {
    name: "a shared timer",
    path: ["timer", "user", SIGNED_IN_USER.id],
    render: signedOut(() => (
      <SharedTimer
        account={SIGNED_IN_USER.id}
        initial={{ workMinutes: 120, breakMinutes: 60, startMs: 0 }}
        theme={undefined}
      />
    )),
  },
  {
    name: "a running timer",
    path: ["timer", "120", "60", "0"],
    render: signedInPage(noData, () =>
      FixedTimerPage({
        params: Promise.resolve({ work: "120", break: "60", start: "0" }),
        searchParams: NO_PARAMS,
      }),
    ),
    open: async (): Promise<void> => {
      await page
        .getByRole(...named("timer", TIMER_COPY.remainingLabel))
        .findElement();
    },
  },

  {
    name: "the Profile page",
    path: ["profile"],
    render: signedInPage(noData, ProfilePage),
  },
  {
    name: "the Settings page",
    path: ["settings"],
    render: signedInPage(noData, SettingsPage),
  },
];

export type { PhonePage };
export { PHONE_PAGES };
