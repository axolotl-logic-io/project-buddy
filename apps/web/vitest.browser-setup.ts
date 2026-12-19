// The browser tests (*.browser.test.tsx) render with the site's stylesheet,
// Tailwind utilities included, as the root layout does.
import { createElement, type ReactNode } from "react";
import type { TestError } from "vitest";
import { beforeEach, vi } from "vitest";
import type * as ActivityActions from "@/actions/activities/activity-actions.ts";
import type * as EssayActions from "@/actions/essays/essay-actions.ts";
import type * as MembershipActions from "@/actions/grimoires/membership-actions.ts";
import type * as SprintAction from "@/actions/timer/sprint-action.ts";
import type * as ZoteroActions from "@/actions/zotero/zotero-actions.ts";
import type * as ActivityReads from "@/server/reads/activities/activity-reads.ts";
import type * as EssayNoteReads from "@/server/reads/essays/essay-note-reads.ts";
import type * as EssayReads from "@/server/reads/essays/essay-reads.ts";
import type * as EssayWordReads from "@/server/reads/essays/essay-word-reads.ts";
import type * as GrimoireIndexStore from "@/server/reads/grimoires/grimoire-index-store.ts";
import type * as MembershipReads from "@/server/reads/grimoires/membership-reads.ts";
import type * as SpellReads from "@/server/reads/passages/spell-reads.ts";
import type * as StreakReads from "@/server/reads/streaks/streak-reads.ts";
import { DEFAULT_THEME_ATTRIBUTES } from "@/shared/presentation/themes/theme-choice.ts";
import "./src/app/globals.css";

vi.mock(import("vitest-browser-react"), async (importOriginal) => {
  const [browser, { NotificationProvider }] = await Promise.all([
    importOriginal(),
    import("@/client/features/site/notification.tsx"),
  ]);
  return {
    ...browser,
    render: (
      ui: ReactNode,
      options?: Parameters<typeof browser.render>[1],
    ): ReturnType<typeof browser.render> => {
      const Inner = options?.wrapper;
      function Wrapper({
        children,
      }: {
        readonly children: ReactNode;
      }): ReactNode {
        let content = children;
        if (Inner !== undefined) {
          content = createElement(Inner, null, children);
        }
        return createElement(NotificationProvider, null, content);
      }
      return browser.render(ui, { ...options, wrapper: Wrapper });
    },
  };
});

// Server Actions are RPC boundaries in the site. Keep their server imports
// out of browser component tests. Every action's default throws, naming
// it, so a test that reaches an action supplies its own answer, in the test
// or its beforeEach, rather than passing on a silent default. Each test
// starts from these defaults again (vitest.mock-isolation.mts).
function unmocked(name: string): () => never {
  return (): never => {
    throw new Error(`Mock ${name} in this test`);
  };
}

vi.mock(import("@/server/reads/activities/activity-reads.ts"), () => ({
  readActivityHeader: vi
    .fn<typeof ActivityReads.readActivityHeader>()
    .mockResolvedValue(undefined),
  readTodayActivities: vi
    .fn<typeof ActivityReads.readTodayActivities>()
    .mockResolvedValue({ today: "2026-12-18", activities: [] }),
  readActivitySchedule: vi.fn<typeof ActivityReads.readActivitySchedule>(
    unmocked("readActivitySchedule"),
  ),
  readActivityChoices: vi.fn<typeof ActivityReads.readActivityChoices>(
    unmocked("readActivityChoices"),
  ),
}));

vi.mock(import("@/actions/activities/activity-actions.ts"), () => ({
  saveActivityAction: vi.fn<typeof ActivityActions.saveActivityAction>(
    unmocked("saveActivityAction"),
  ),
}));

vi.mock(import("@/actions/grimoires/grimoire-actions.ts"), () => ({
  changeGrimoireStatusAction: vi.fn<
    typeof import("@/actions/grimoires/grimoire-actions.ts").changeGrimoireStatusAction
  >(unmocked("changeQuestStatusAction")),
  startGrimoireAction: vi.fn<
    typeof import("@/actions/grimoires/grimoire-actions.ts").startGrimoireAction
  >(unmocked("startQuestAction")),
}));

vi.mock(import("@/actions/grimoires/rename-grimoire-action.ts"), () => ({
  renameGrimoireAction: vi.fn<
    typeof import("@/actions/grimoires/rename-grimoire-action.ts").renameGrimoireAction
  >(unmocked("renameQuestAction")),
}));

// Home and quest panels read the same health and fight replay.
vi.mock(
  import("@/server/reads/health/health-store.ts"),
  () => import("./test/integration/health/health-store-test-kit.ts"),
);

vi.mock(import("@/actions/fights/fight-actions.ts"), () => ({
  changeFightAction: vi.fn<
    typeof import("@/actions/fights/fight-actions.ts").changeFightAction
  >(unmocked("changeFightAction")),
}));

// A WebKit error's stack lists only its frames, without the "Name: message"
// line Chromium's starts with, and reporters that print an error's stack
// rather than its message, such as the JSON reporter, then show a failure as
// a bare frame. Each failed test's errors, and their causes, get that line.
function withMessageInStack(error: TestError): void {
  const heading = `${error.name ?? "Error"}: ${error.message}`;
  if (error.stack !== undefined && !error.stack.startsWith(heading)) {
    error.stack = `${heading}\n${error.stack}`;
  }
  if (error.cause !== undefined) {
    withMessageInStack(error.cause);
  }
}

// The site's sound effects play muted. Playwright mutes Chromium but not
// WebKit, whose sounds would otherwise reach the developer's speakers from
// every test that crosses a timer period or earns experience. Muted, a sound
// still plays, or is refused, as it would be aloud, and listenForSounds
// (test/support/sound-test-kit.ts) still hears it. This is a wrapper rather
// than a spy so that restoring mocks between tests leaves it in place.
const mediaPlay: unknown = Object.getOwnPropertyDescriptor(
  HTMLMediaElement.prototype,
  "play",
)?.value;
function isMediaPlay(value: unknown): value is HTMLMediaElement["play"] {
  return typeof value === "function";
}
HTMLMediaElement.prototype.play = function playMuted(
  this: HTMLMediaElement,
): Promise<void> {
  this.muted = true;
  if (!isMediaPlay(mediaPlay)) {
    throw new Error("The browser does not implement HTMLMediaElement.play");
  }
  return mediaPlay.call(this);
};

beforeEach(({ onTestFailed }) => {
  // Component tests skip RootLayout, which supplies these theme tokens.
  for (const [name, value] of Object.entries(DEFAULT_THEME_ATTRIBUTES)) {
    document.documentElement.setAttribute(name, value);
  }
  localStorage.clear();
  sessionStorage.clear();
  onTestFailed(({ task }) => {
    for (const error of task.result?.errors ?? []) {
      withMessageInStack(error);
    }
  });
});

// The site panel's Quick Note dialog and a quest's Quick Notes tab reach these
// from every signed-in page. Tests of those flows supply their own results.

vi.mock(import("@/actions/timer/current-timer-actions.ts"), () => ({
  startCurrentTimerAction:
    vi.fn<
      typeof import("@/actions/timer/current-timer-actions.ts").startCurrentTimerAction
    >(),
}));

vi.mock(import("@/actions/timer/sprint-action.ts"), () => ({
  readSprintWordsAction: vi.fn<typeof SprintAction.readSprintWordsAction>(
    unmocked("readSprintWordsAction"),
  ),
}));

// Quests and a quest's Members tab reach these. Tests of membership flows
// supply their own results; by default a quest shows no Members tab, the
// user has no pending invitations, and no emailed link is an invitation's.
vi.mock(import("@/actions/grimoires/membership-actions.ts"), () => ({
  inviteToGrimoireAction: vi.fn<
    typeof MembershipActions.inviteToGrimoireAction
  >(unmocked("inviteToQuestAction")),
  removeFromGrimoireAction: vi.fn<
    typeof MembershipActions.removeFromGrimoireAction
  >(unmocked("removeFromQuestAction")),
  answerInvitationAction: vi.fn<
    typeof MembershipActions.answerInvitationAction
  >(unmocked("answerInvitationAction")),
}));

vi.mock(import("@/server/reads/grimoires/membership-reads.ts"), () => ({
  listGrimoirePeople: vi.fn<typeof MembershipReads.listGrimoirePeople>(() =>
    Promise.resolve(undefined),
  ),
  listPendingGrimoires: vi.fn<typeof MembershipReads.listPendingGrimoires>(() =>
    Promise.resolve([]),
  ),
  readInvitationLink: vi.fn<typeof MembershipReads.readInvitationLink>(() =>
    Promise.resolve(undefined),
  ),
}));

vi.mock(import("@/server/reads/passages/passage-reads.ts"), () => {
  const readPassages = vi.fn<
    typeof import("@/server/reads/passages/passage-reads.ts").readPassages
  >(() => Promise.resolve([]));
  return {
    readPassages,
    readGrimoirePassage: vi.fn<
      typeof import("@/server/reads/passages/passage-reads.ts").readGrimoirePassage
    >(async (user, questId, listId) =>
      (await readPassages(user, questId)).find(({ id }) => id === listId),
    ),
  };
});

vi.mock(import("@/server/reads/passages/passage-pin-reads.ts"), () => ({
  readPassagePins: vi.fn<
    typeof import("@/server/reads/passages/passage-pin-reads.ts").readPassagePins
  >(() => Promise.resolve([])),
}));

vi.mock(import("@/actions/passages/passage-pin-actions.ts"), () => ({
  pinPassageAction: vi.fn<
    typeof import("@/actions/passages/passage-pin-actions.ts").pinPassageAction
  >(unmocked("pinListAction")),
  placePinnedPassageAction: vi.fn<
    typeof import("@/actions/passages/passage-pin-actions.ts").placePinnedPassageAction
  >(unmocked("placePinnedListAction")),
}));

vi.mock(import("@/server/reads/passages/passage-move-choices.ts"), () => ({
  readMoveGrimoires: vi.fn<
    typeof import("@/server/reads/passages/passage-move-choices.ts").readMoveGrimoires
  >(() => Promise.resolve([])),
}));

vi.mock(import("@/actions/passages/passage-actions.ts"), () => ({
  savePassageAction: vi.fn<
    typeof import("@/actions/passages/passage-actions.ts").savePassageAction
  >(unmocked("saveListAction")),
}));

vi.mock(import("@/server/reads/passages/spell-reads.ts"), () => ({
  readSpells: vi.fn<typeof SpellReads.readSpells>(() => Promise.resolve([])),
  readSpellsNow: vi.fn<typeof SpellReads.readSpellsNow>(() =>
    Promise.resolve([]),
  ),
}));

vi.mock(import("@/actions/passages/spell-actions.ts"), () => ({
  changeSpellAction: vi.fn<
    typeof import("@/actions/passages/spell-actions.ts").changeSpellAction
  >(unmocked("changeListItemAction")),
}));

vi.mock(import("@/actions/passages/quick-add-actions.ts"), () => ({
  listQuickAddGrimoires: vi.fn<
    typeof import("@/actions/passages/quick-add-actions.ts").listQuickAddGrimoires
  >(unmocked("listQuickAddQuests")),
  saveQuickAdd: vi.fn<
    typeof import("@/actions/passages/quick-add-actions.ts").saveQuickAdd
  >(unmocked("saveQuickAdd")),
}));

vi.mock(import("@/actions/streaks/streak-actions.ts"), () => ({
  markTaskPeriodAction: vi.fn<
    typeof import("@/actions/streaks/streak-actions.ts").markTaskPeriodAction
  >(unmocked("markTaskPeriodAction")),
}));
vi.mock(import("@/server/reads/streaks/streak-add-store.ts"), () => ({
  readStreakTaskPassages: vi.fn<
    typeof import("@/server/reads/streaks/streak-add-store.ts").readStreakTaskPassages
  >(() => Promise.resolve({ choices: [], defaults: {} })),
}));

vi.mock(import("@/server/reads/streaks/streak-reads.ts"), () => ({
  readTaskHistory: vi.fn<typeof StreakReads.readTaskHistory>(() =>
    Promise.resolve(undefined),
  ),
  readRecurringTasks: vi.fn<typeof StreakReads.readRecurringTasks>(() =>
    Promise.resolve([]),
  ),
  readStreakGrimoires: vi.fn<typeof StreakReads.readStreakGrimoires>(() =>
    Promise.resolve([]),
  ),
}));

vi.mock(import("@/actions/tallies/tally-actions.ts"), () => ({
  incrementTallyAction: vi.fn<
    typeof import("@/actions/tallies/tally-actions.ts").incrementTallyAction
  >(unmocked("incrementTallyAction")),
  setTallyDayAction: vi.fn<
    typeof import("@/actions/tallies/tally-actions.ts").setTallyDayAction
  >(unmocked("setTallyDayAction")),
}));
vi.mock(import("@/server/reads/tallies/tally-reads.ts"), () => ({
  readGrimoireTallies: vi.fn<
    typeof import("@/server/reads/tallies/tally-reads.ts").readGrimoireTallies
  >(() => Promise.resolve(undefined)),
}));

// Home reads the dates coming up and the Dates lists it can add to, and a
// quest's page its today. Tests of those pages supply their own answers; by
// default nothing is coming up, there is no Dates list and the quest's
// today is 30 November 2026.
vi.mock(import("@/server/reads/passages/date-store.ts"), () => ({
  readComingUp: vi.fn<
    typeof import("@/server/reads/passages/date-store.ts").readComingUp
  >(() => Promise.resolve([])),
  readGrimoireToday: vi.fn<
    typeof import("@/server/reads/passages/date-store.ts").readGrimoireToday
  >(() => Promise.resolve("2026-11-30")),
  readPropheciesPassages: vi.fn<
    typeof import("@/server/reads/passages/date-store.ts").readPropheciesPassages
  >(() => Promise.resolve({ choices: [], defaultPassage: undefined })),
}));

// Quests reads these. Tests of the page supply their own answers; by
// default the user has no quests and no task matches, and
// the page counts its words to the test's own time.
vi.mock(import("@/server/reads/grimoires/grimoire-index-store.ts"), () => ({
  readGrimoireEntries: vi.fn<typeof GrimoireIndexStore.readGrimoireEntries>(
    () => Promise.resolve([]),
  ),
  readLibraryTime: vi.fn<typeof GrimoireIndexStore.readLibraryTime>(() =>
    Promise.resolve(new Date()),
  ),
}));
vi.mock(import("@/actions/library/library-pin-actions.ts"), () => ({
  prepareLibraryLifeAction: vi.fn<
    typeof import("@/actions/library/library-pin-actions.ts").prepareLibraryLifeAction
  >(() => Promise.resolve()),
}));
vi.mock(import("@/server/reads/library/library-search-store.ts"), () => ({
  searchLibrary: vi.fn<
    typeof import("@/server/reads/library/library-search-store.ts").searchLibrary
  >(() => Promise.resolve({ passages: [], spells: [] })),
}));
vi.mock(import("@/server/reads/library/library-pin-reads.ts"), () => ({
  readLibraryPins: vi.fn<
    typeof import("@/server/reads/library/library-pin-reads.ts").readLibraryPins
  >(() => Promise.resolve([])),
}));

// Home reads the user's pinned sections. Page tests show every section, in
// a row of its own.
vi.mock(import("@/server/reads/home/home-pin-reads.ts"), async () => {
  const { EVERY_HOME_PIN } = await import(
    "./test/support/home-pins-test-kit.ts"
  );
  return {
    readHomePins: vi.fn<
      typeof import("@/server/reads/home/home-pin-reads.ts").readHomePins
    >(() => Promise.resolve(EVERY_HOME_PIN)),
  };
});
vi.mock(import("@/actions/home/home-pin-actions.ts"), () => ({
  changeHomePinAction: vi.fn<
    typeof import("@/actions/home/home-pin-actions.ts").changeHomePinAction
  >(unmocked("changeHomePinAction")),
}));

// A quest's page reads its Zotero Collection lists and Zotero setup. Tests
// of those pages supply their own answers; by default a quest has no
// Zotero Collection lists and the user hasn't connected Zotero.
vi.mock(import("@/server/reads/zotero/zotero-passage-reads.ts"), () => ({
  readZoteroPassage: vi.fn<
    typeof import("@/server/reads/zotero/zotero-passage-reads.ts").readZoteroPassage
  >(() => Promise.resolve(undefined)),
  readZoteroReferences: vi.fn<
    typeof import("@/server/reads/zotero/zotero-passage-reads.ts").readZoteroReferences
  >(() => Promise.resolve([])),
}));
vi.mock(import("@/server/reads/zotero/zotero-connection-reads.ts"), () => ({
  readZoteroSetup: vi.fn<
    typeof import("@/server/reads/zotero/zotero-connection-reads.ts").readZoteroSetup
  >(() => Promise.resolve({ kind: "not-connected" })),
}));
vi.mock(import("@/actions/zotero/zotero-actions.ts"), () => ({
  changeZoteroReferenceAction: vi.fn<
    typeof ZoteroActions.changeZoteroReferenceAction
  >(unmocked("changeZoteroReferenceAction")),
  connectZoteroAction: vi.fn<typeof ZoteroActions.connectZoteroAction>(
    unmocked("connectZoteroAction"),
  ),
  createZoteroPassageAction: vi.fn<
    typeof ZoteroActions.createZoteroPassageAction
  >(unmocked("createZoteroListAction")),
  discardZoteroChangesAction: vi.fn<
    typeof ZoteroActions.discardZoteroChangesAction
  >(unmocked("discardZoteroChangesAction")),
  disconnectZoteroAction: vi.fn<typeof ZoteroActions.disconnectZoteroAction>(
    unmocked("disconnectZoteroAction"),
  ),
  saveZoteroNoteAction: vi.fn<typeof ZoteroActions.saveZoteroNoteAction>(
    unmocked("saveZoteroNoteAction"),
  ),
  removeZoteroPassageAction: vi.fn<
    typeof ZoteroActions.removeZoteroPassageAction
  >(unmocked("removeZoteroListAction")),
  saveZoteroPassageSettingsAction: vi.fn<
    typeof ZoteroActions.saveZoteroPassageSettingsAction
  >(unmocked("saveZoteroListSettingsAction")),
  syncZoteroPassageAction: vi.fn<typeof ZoteroActions.syncZoteroPassageAction>(
    unmocked("syncZoteroListAction"),
  ),
}));

vi.mock(import("@/server/reads/essays/essay-reads.ts"), () => ({
  readEssayExport: vi.fn<typeof EssayReads.readEssayExport>(),
  readEssayOutline: vi.fn<typeof EssayReads.readEssayOutline>(),
  readEssaySummary: vi.fn<typeof EssayReads.readEssaySummary>(),
  readParagraphEditor: vi.fn<typeof EssayReads.readParagraphEditor>(),
}));

vi.mock(import("@/server/reads/essays/essay-note-reads.ts"), () => ({
  readEssayNotes: vi.fn<typeof EssayNoteReads.readEssayNotes>(() =>
    Promise.resolve([]),
  ),
}));

vi.mock(import("@/server/reads/essays/essay-word-reads.ts"), () => ({
  readEssayTools: vi.fn<typeof EssayWordReads.readEssayTools>(() =>
    Promise.resolve(undefined),
  ),
}));

vi.mock(import("@/actions/essays/essay-actions.ts"), () => ({
  changeOutlineAction: vi.fn<typeof EssayActions.changeOutlineAction>(
    unmocked("changeOutlineAction"),
  ),
  removeEssayAction: vi.fn<typeof EssayActions.removeEssayAction>(
    unmocked("removeEssayAction"),
  ),
  saveEssayNoteAction: vi.fn<typeof EssayActions.saveEssayNoteAction>(
    unmocked("saveEssayNoteAction"),
  ),
  saveParagraphAction: vi.fn<typeof EssayActions.saveParagraphAction>(
    unmocked("saveParagraphAction"),
  ),
}));
