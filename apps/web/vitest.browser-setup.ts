// The browser tests (*.browser.test.tsx) render with the site's stylesheet,
// Tailwind utilities included, as the root layout does.
import type { TestError } from "vitest";
import { beforeEach, vi } from "vitest";
import type * as EssayActions from "@/essays/essay-actions.ts";
import type * as EssayStore from "@/essays/essay-store.ts";
import type * as EssayWordStore from "@/essays/essay-word-store.ts";
import type * as ListItemStore from "@/lists/list-item-store.ts";
import type * as PerformanceActions from "@/performances/performance-actions.ts";
import type * as MembershipActions from "@/quests/membership-actions.ts";
import type * as MembershipStore from "@/quests/membership-store.ts";
import type * as QuestIndexStore from "@/quests/quest-index-store.ts";
import type * as RiteActions from "@/rites/rite-actions.ts";
import type * as StreakStore from "@/streaks/streak-store.ts";
import type * as SprintAction from "@/timer/sprint-action.ts";
import type * as ZoteroActions from "@/zotero/zotero-actions.ts";
import "./src/app/globals.css";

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

vi.mock(
  import("@/app/(stream)/(site)/(workspace)/quests/status-actions.ts"),
  () => ({
    changeQuestStatusAction: vi.fn<
      typeof import("@/app/(stream)/(site)/(workspace)/quests/status-actions.ts").changeQuestStatusAction
    >(unmocked("changeQuestStatusAction")),
  }),
);

// New quest (src/components/new-quest.tsx) reaches this action from the
// trail band on Quests; actions run on the server.
vi.mock(import("@/app/(stream)/(site)/(workspace)/quests/actions.ts"), () => ({
  startQuestAction: vi.fn<
    typeof import("@/app/(stream)/(site)/(workspace)/quests/actions.ts").startQuestAction
  >(unmocked("startQuestAction")),
}));

vi.mock(import("@/quests/rename-quest-action.ts"), () => ({
  renameQuestAction: vi.fn<
    typeof import("@/quests/rename-quest-action.ts").renameQuestAction
  >(unmocked("renameQuestAction")),
}));

// Home and quest panels read the same health and fight replay.
vi.mock(
  import("@/health/health-store.ts"),
  () => import("./test/component-integration/health/health-store-test-kit.ts"),
);

vi.mock(import("@/fights/fight-actions.ts"), () => ({
  changeFightAction: vi.fn<
    typeof import("@/fights/fight-actions.ts").changeFightAction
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

// Vitest shows each test file's page in an iframe on its own runner page.
// As an inline box, the iframe leaves a few pixels below it, so the runner
// page is that much taller than the window. A test's scrollIntoView() or
// focus() then scrolls the runner page too, and the offset lasts into later
// tests and files, pushing what is pinned to the top of the window above it
// by those pixels (#624). As a block, the iframe fills the runner page
// exactly, which then can't scroll.
const RUNNER_STYLE_ID = "vitest-tester-frame-fills-page";
function keepRunnerPageStill(): void {
  const runner = window.parent.document;
  if (
    runner === document ||
    runner.querySelector(`#${RUNNER_STYLE_ID}`) !== null
  ) {
    return;
  }
  const style = runner.createElement("style");
  style.id = RUNNER_STYLE_ID;
  style.textContent = "iframe[data-vitest] { display: block; }";
  runner.head.append(style);
}

// A user's keys and focus go to the page they are using, but a test file's
// page opens in an iframe that its runner page holds focus outside of. In
// Firefox, a script's first focus() in that page then moves focus only as
// far as the iframe, so the element stays unfocused and keys meant for it
// do nothing (#1466). Each test starts with its page focused, as the site's
// window is when someone uses it.
function focusTestPage(): void {
  if (!document.hasFocus()) {
    window.focus();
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
  keepRunnerPageStill();
  focusTestPage();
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

// A running timer reports its presence as it opens, so a test that runs
// one supplies the answer.
vi.mock(import("@/timer/presence-action.ts"), () => ({
  reportTimerPresenceAction: vi.fn<
    typeof import("@/timer/presence-action.ts").reportTimerPresenceAction
  >(unmocked("reportTimerPresenceAction")),
}));

vi.mock(import("@/timer/sprint-action.ts"), () => ({
  readSprintWordsAction: vi.fn<typeof SprintAction.readSprintWordsAction>(
    unmocked("readSprintWordsAction"),
  ),
}));

// Quests and a quest's Members tab reach these. Tests of membership flows
// supply their own results; by default a quest shows no Members tab, the
// user has no pending invitations, and no emailed link is an invitation's.
vi.mock(import("@/quests/membership-actions.ts"), () => ({
  inviteToQuestAction: vi.fn<typeof MembershipActions.inviteToQuestAction>(
    unmocked("inviteToQuestAction"),
  ),
  removeFromQuestAction: vi.fn<typeof MembershipActions.removeFromQuestAction>(
    unmocked("removeFromQuestAction"),
  ),
  answerInvitationAction: vi.fn<
    typeof MembershipActions.answerInvitationAction
  >(unmocked("answerInvitationAction")),
}));

vi.mock(import("@/quests/membership-store.ts"), () => ({
  listQuestPeople: vi.fn<typeof MembershipStore.listQuestPeople>(() =>
    Promise.resolve(undefined),
  ),
  listPendingQuests: vi.fn<typeof MembershipStore.listPendingQuests>(() =>
    Promise.resolve([]),
  ),
  readInvitationLink: vi.fn<typeof MembershipStore.readInvitationLink>(() =>
    Promise.resolve(undefined),
  ),
}));

// Signed-in pages report visible visits, so a test that renders one supplies
// the answer.
vi.mock(import("@/visits/visit-report.ts"), () => ({
  reportVisit: vi.fn<typeof import("@/visits/visit-report.ts").reportVisit>(
    unmocked("reportVisit"),
  ),
}));

vi.mock(import("@/lists/list-store.ts"), () => ({
  readLists: vi.fn<typeof import("@/lists/list-store.ts").readLists>(() =>
    Promise.resolve([]),
  ),
}));

vi.mock(import("@/lists/list-pin-store.ts"), () => ({
  readListPins: vi.fn<typeof import("@/lists/list-pin-store.ts").readListPins>(
    () => Promise.resolve([]),
  ),
}));

vi.mock(import("@/lists/list-pin-actions.ts"), () => ({
  pinListAction: vi.fn<
    typeof import("@/lists/list-pin-actions.ts").pinListAction
  >(unmocked("pinListAction")),
  placePinnedListAction: vi.fn<
    typeof import("@/lists/list-pin-actions.ts").placePinnedListAction
  >(unmocked("placePinnedListAction")),
}));

vi.mock(import("@/lists/list-move-choices.ts"), () => ({
  readMoveQuests: vi.fn<
    typeof import("@/lists/list-move-choices.ts").readMoveQuests
  >(() => Promise.resolve([])),
}));

vi.mock(import("@/lists/list-actions.ts"), () => ({
  saveListAction: vi.fn<
    typeof import("@/lists/list-actions.ts").saveListAction
  >(unmocked("saveListAction")),
}));

vi.mock(import("@/lists/rename-list-action.ts"), () => ({
  renameListAction: vi.fn<
    typeof import("@/lists/rename-list-action.ts").renameListAction
  >(unmocked("renameListAction")),
}));

vi.mock(import("@/lists/list-item-store.ts"), () => ({
  readListItem: vi.fn<typeof ListItemStore.readListItem>(
    unmocked("readListItem"),
  ),
  readListItems: vi.fn<typeof ListItemStore.readListItems>(() =>
    Promise.resolve([]),
  ),
  readListItemsNow: vi.fn<typeof ListItemStore.readListItemsNow>(() =>
    Promise.resolve([]),
  ),
  readNextTasks: vi.fn<typeof ListItemStore.readNextTasks>(() =>
    Promise.resolve([]),
  ),
}));

vi.mock(import("@/lists/list-item-actions.ts"), () => ({
  changeListItemAction: vi.fn<
    typeof import("@/lists/list-item-actions.ts").changeListItemAction
  >(unmocked("changeListItemAction")),
}));

vi.mock(import("@/lists/list-item-note-store.ts"), () => ({
  readListItemNotes: vi.fn<
    typeof import("@/lists/list-item-note-store.ts").readListItemNotes
  >(unmocked("readListItemNotes")),
}));

vi.mock(import("@/lists/list-item-note-actions.ts"), () => ({
  changeListItemNoteAction: vi.fn<
    typeof import("@/lists/list-item-note-actions.ts").changeListItemNoteAction
  >(unmocked("changeListItemNoteAction")),
}));

vi.mock(import("@/performances/performance-store.ts"), () => ({
  listPerformances: vi.fn<
    typeof import("@/performances/performance-store.ts").listPerformances
  >(() => Promise.resolve([])),
  readPerformanceMessages: vi.fn<
    typeof import("@/performances/performance-store.ts").readPerformanceMessages
  >(() => Promise.resolve([])),
}));

vi.mock(import("@/rites/rite-store.ts"), () => ({
  listRites: vi.fn<typeof import("@/rites/rite-store.ts").listRites>(() =>
    Promise.resolve([]),
  ),
  readRite: vi.fn<typeof import("@/rites/rite-store.ts").readRite>(() =>
    Promise.resolve(undefined),
  ),
}));

vi.mock(import("@/performances/performance-actions.ts"), () => ({
  startPerformanceAction: vi.fn<
    typeof PerformanceActions.startPerformanceAction
  >(unmocked("startPerformanceAction")),
  stopPerformanceAction: vi.fn<typeof PerformanceActions.stopPerformanceAction>(
    unmocked("stopPerformanceAction"),
  ),
  sendMessageAction: vi.fn<typeof PerformanceActions.sendMessageAction>(
    unmocked("sendMessageAction"),
  ),
}));

vi.mock(import("@/rites/rite-actions.ts"), () => ({
  saveRiteAction: vi.fn<typeof RiteActions.saveRiteAction>(
    unmocked("saveRiteAction"),
  ),
  copyRiteAction: vi.fn<typeof RiteActions.copyRiteAction>(
    unmocked("copyRiteAction"),
  ),
  changeRiteAction: vi.fn<typeof RiteActions.changeRiteAction>(
    unmocked("changeRiteAction"),
  ),
}));

vi.mock(import("@/lists/quick-add-actions.ts"), () => ({
  listQuickAddQuests: vi.fn<
    typeof import("@/lists/quick-add-actions.ts").listQuickAddQuests
  >(unmocked("listQuickAddQuests")),
  saveQuickAdd: vi.fn<
    typeof import("@/lists/quick-add-actions.ts").saveQuickAdd
  >(unmocked("saveQuickAdd")),
}));

vi.mock(import("@/streaks/streak-actions.ts"), () => ({
  markTaskPeriodAction: vi.fn<
    typeof import("@/streaks/streak-actions.ts").markTaskPeriodAction
  >(unmocked("markTaskPeriodAction")),
}));
vi.mock(import("@/streaks/streak-add-store.ts"), () => ({
  readStreakTaskLists: vi.fn<
    typeof import("@/streaks/streak-add-store.ts").readStreakTaskLists
  >(() => Promise.resolve({ choices: [], defaults: {} })),
}));

vi.mock(import("@/streaks/streak-store.ts"), () => ({
  readTaskHistory: vi.fn<typeof StreakStore.readTaskHistory>(() =>
    Promise.resolve(undefined),
  ),
  readTaskHistoryNow: vi.fn<typeof StreakStore.readTaskHistoryNow>(() =>
    Promise.resolve(undefined),
  ),
  readRecurringTasks: vi.fn<typeof StreakStore.readRecurringTasks>(() =>
    Promise.resolve([]),
  ),
  readStreakQuests: vi.fn<typeof StreakStore.readStreakQuests>(() =>
    Promise.resolve([]),
  ),
}));

vi.mock(import("@/tallies/tally-actions.ts"), () => ({
  incrementTallyAction: vi.fn<
    typeof import("@/tallies/tally-actions.ts").incrementTallyAction
  >(unmocked("incrementTallyAction")),
  setTallyDayAction: vi.fn<
    typeof import("@/tallies/tally-actions.ts").setTallyDayAction
  >(unmocked("setTallyDayAction")),
}));
vi.mock(import("@/tallies/tally-store.ts"), () => ({
  readQuestTallies: vi.fn<
    typeof import("@/tallies/tally-store.ts").readQuestTallies
  >(() => Promise.resolve(undefined)),
}));

// Home reads the dates coming up and the Dates lists it can add to, and a
// quest's page its today. Tests of those pages supply their own answers; by
// default nothing is coming up, there is no Dates list and the quest's
// today is 30 November 2026.
vi.mock(import("@/lists/date-store.ts"), () => ({
  readComingUp: vi.fn<typeof import("@/lists/date-store.ts").readComingUp>(() =>
    Promise.resolve([]),
  ),
  readQuestToday: vi.fn<typeof import("@/lists/date-store.ts").readQuestToday>(
    () => Promise.resolve("2026-11-30"),
  ),
  readDateLists: vi.fn<typeof import("@/lists/date-store.ts").readDateLists>(
    () => Promise.resolve({ choices: [], defaultList: undefined }),
  ),
}));

// Quests reads these. Tests of the page supply their own answers; by
// default the user has no quests, no Life yet and no task matches, and
// the page counts its words to the test's own time.
vi.mock(import("@/quests/quest-index-store.ts"), () => ({
  readQuestEntries: vi.fn<typeof QuestIndexStore.readQuestEntries>(() =>
    Promise.resolve([]),
  ),
  readLife: vi.fn<typeof QuestIndexStore.readLife>(() =>
    Promise.resolve(undefined),
  ),
  readFinderTime: vi.fn<typeof QuestIndexStore.readFinderTime>(() =>
    Promise.resolve(new Date()),
  ),
}));
vi.mock(import("@/tasks/task-search-store.ts"), () => ({
  searchTasks: vi.fn<typeof import("@/tasks/task-search-store.ts").searchTasks>(
    () => Promise.resolve([]),
  ),
}));

// A quest's page reads its Zotero Collection lists and Zotero setup. Tests
// of those pages supply their own answers; by default a quest has no
// Zotero Collection lists and the user hasn't connected Zotero.
vi.mock(import("@/zotero/zotero-list-store.ts"), () => ({
  readZoteroLists: vi.fn<
    typeof import("@/zotero/zotero-list-store.ts").readZoteroLists
  >(() => Promise.resolve([])),
  readZoteroList: vi.fn<
    typeof import("@/zotero/zotero-list-store.ts").readZoteroList
  >(() => Promise.resolve(undefined)),
}));
vi.mock(import("@/zotero/zotero-connection.ts"), () => ({
  readZoteroSetup: vi.fn<
    typeof import("@/zotero/zotero-connection.ts").readZoteroSetup
  >(() => Promise.resolve({ kind: "not-connected" })),
}));
vi.mock(import("@/zotero/zotero-actions.ts"), () => ({
  buryZoteroReferenceAction: vi.fn<
    typeof ZoteroActions.buryZoteroReferenceAction
  >(unmocked("buryZoteroReferenceAction")),
  connectZoteroAction: vi.fn<typeof ZoteroActions.connectZoteroAction>(
    unmocked("connectZoteroAction"),
  ),
  createZoteroListAction: vi.fn<typeof ZoteroActions.createZoteroListAction>(
    unmocked("createZoteroListAction"),
  ),
  discardZoteroChangesAction: vi.fn<
    typeof ZoteroActions.discardZoteroChangesAction
  >(unmocked("discardZoteroChangesAction")),
  disconnectZoteroAction: vi.fn<typeof ZoteroActions.disconnectZoteroAction>(
    unmocked("disconnectZoteroAction"),
  ),
  markZoteroReferenceAction: vi.fn<
    typeof ZoteroActions.markZoteroReferenceAction
  >(unmocked("markZoteroReferenceAction")),
  moveZoteroReferenceAction: vi.fn<
    typeof ZoteroActions.moveZoteroReferenceAction
  >(unmocked("moveZoteroReferenceAction")),
  saveZoteroNoteAction: vi.fn<typeof ZoteroActions.saveZoteroNoteAction>(
    unmocked("saveZoteroNoteAction"),
  ),
  removeZoteroListAction: vi.fn<typeof ZoteroActions.removeZoteroListAction>(
    unmocked("removeZoteroListAction"),
  ),
  saveZoteroListSettingsAction: vi.fn<
    typeof ZoteroActions.saveZoteroListSettingsAction
  >(unmocked("saveZoteroListSettingsAction")),
  syncZoteroListAction: vi.fn<typeof ZoteroActions.syncZoteroListAction>(
    unmocked("syncZoteroListAction"),
  ),
}));

vi.mock(import("@/essays/essay-store.ts"), () => ({
  readEssayExport: vi.fn<typeof EssayStore.readEssayExport>(),
  readEssayOutline: vi.fn<typeof EssayStore.readEssayOutline>(),
  readParagraphEditor: vi.fn<typeof EssayStore.readParagraphEditor>(),
}));

vi.mock(import("@/essays/essay-word-store.ts"), () => ({
  readEssayTools: vi.fn<typeof EssayWordStore.readEssayTools>(() =>
    Promise.resolve(undefined),
  ),
}));

vi.mock(import("@/essays/essay-actions.ts"), () => ({
  changeOutlineAction: vi.fn<typeof EssayActions.changeOutlineAction>(
    unmocked("changeOutlineAction"),
  ),
  removeEssayAction: vi.fn<typeof EssayActions.removeEssayAction>(
    unmocked("removeEssayAction"),
  ),
  saveParagraphAction: vi.fn<typeof EssayActions.saveParagraphAction>(
    unmocked("saveParagraphAction"),
  ),
}));
