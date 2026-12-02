// The browser tests (*.browser.test.tsx) render with the site's stylesheet,
// Tailwind utilities included, as the root layout does.
import type { TestError } from "vitest";
import { beforeEach, vi } from "vitest";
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

vi.mock("@/app/(stream)/(site)/(workspace)/quests/status-actions.ts", () => ({
  changeQuestStatusAction: vi.fn(unmocked("changeQuestStatusAction")),
}));

// New quest (src/components/new-quest.tsx) reaches this action from the
// trail band on Quests; actions run on the server.
vi.mock("@/app/(stream)/(site)/(workspace)/quests/actions.ts", () => ({
  startQuestAction: vi.fn(unmocked("startQuestAction")),
}));

vi.mock("@/quests/rename-quest-action.ts", () => ({
  renameQuestAction: vi.fn(unmocked("renameQuestAction")),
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

keepRunnerPageStill();

// The site's sound effects play muted. Playwright mutes Chromium but not
// WebKit, whose sounds would otherwise reach the developer's speakers from
// every test that crosses a timer period or earns experience. Muted, a sound
// still plays, or is refused, as it would be aloud, and listenForSounds
// (test/support/sound-test-kit.ts) still hears it. This is a wrapper rather
// than a spy so that restoring mocks between tests leaves it in place.
const { play }: { play: HTMLMediaElement["play"] } = HTMLMediaElement.prototype;
HTMLMediaElement.prototype.play = function playMuted(
  this: HTMLMediaElement,
): Promise<void> {
  this.muted = true;
  return play.call(this);
};

beforeEach(({ onTestFailed }) => {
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
vi.mock("@/timer/presence-action.ts", () => ({
  reportTimerPresenceAction: vi.fn(unmocked("reportTimerPresenceAction")),
}));

vi.mock("@/timer/sprint-action.ts", () => ({
  readSprintWordsAction: vi.fn(unmocked("readSprintWordsAction")),
}));

// Quests and a quest's Members tab reach these. Tests of membership flows
// supply their own results; by default a quest shows no Members tab, the
// user has no pending invitations, and no emailed link is an invitation's.
vi.mock("@/quests/membership-actions.ts", () => ({
  inviteToQuestAction: vi.fn(unmocked("inviteToQuestAction")),
  removeFromQuestAction: vi.fn(unmocked("removeFromQuestAction")),
  answerInvitationAction: vi.fn(unmocked("answerInvitationAction")),
}));

vi.mock("@/quests/membership-store.ts", () => ({
  listQuestPeople: vi.fn(() => Promise.resolve(undefined)),
  listPendingQuests: vi.fn(() => Promise.resolve([])),
  readInvitationLink: vi.fn(() => Promise.resolve(undefined)),
}));

// Signed-in pages report visible visits, so a test that renders one supplies
// the answer.
vi.mock("@/visits/visit-report.ts", () => ({
  reportVisit: vi.fn(unmocked("reportVisit")),
}));

vi.mock("@/lists/list-store.ts", () => ({
  readLists: vi.fn(() => Promise.resolve([])),
}));

vi.mock("@/lists/list-actions.ts", () => ({
  saveListAction: vi.fn(unmocked("saveListAction")),
}));

vi.mock("@/lists/list-item-store.ts", () => ({
  readListItems: vi.fn(() => Promise.resolve([])),
  readListItemsNow: vi.fn(() => Promise.resolve([])),
  readNextTasks: vi.fn(() => Promise.resolve([])),
}));

vi.mock("@/lists/list-item-actions.ts", () => ({
  changeListItemAction: vi.fn(unmocked("changeListItemAction")),
}));

vi.mock("@/performances/performance-store.ts", () => ({
  listPerformances: vi.fn(() => Promise.resolve([])),
  readPerformanceMessages: vi.fn(() => Promise.resolve([])),
}));

vi.mock("@/rites/rite-store.ts", () => ({
  listRites: vi.fn(() => Promise.resolve([])),
  readRite: vi.fn(() => Promise.resolve(undefined)),
}));

vi.mock("@/performances/performance-actions.ts", () => ({
  startPerformanceAction: vi.fn(unmocked("startPerformanceAction")),
  stopPerformanceAction: vi.fn(unmocked("stopPerformanceAction")),
  sendMessageAction: vi.fn(unmocked("sendMessageAction")),
}));

vi.mock("@/rites/rite-actions.ts", () => ({
  saveRiteAction: vi.fn(unmocked("saveRiteAction")),
  copyRiteAction: vi.fn(unmocked("copyRiteAction")),
  changeRiteAction: vi.fn(unmocked("changeRiteAction")),
}));

vi.mock("@/lists/quick-add-actions.ts", () => ({
  listQuickAddQuests: vi.fn(unmocked("listQuickAddQuests")),
  saveQuickAdd: vi.fn(unmocked("saveQuickAdd")),
}));

vi.mock("@/streaks/streak-actions.ts", () => ({
  markTaskPeriodAction: vi.fn(unmocked("markTaskPeriodAction")),
}));
vi.mock("@/streaks/streak-store.ts", () => ({
  readTaskHistory: vi.fn(() => Promise.resolve(undefined)),
  readTaskHistoryNow: vi.fn(() => Promise.resolve(undefined)),
  readRecurringTasks: vi.fn(() => Promise.resolve([])),
  readStreakQuests: vi.fn(() => Promise.resolve([])),
}));

vi.mock("@/tallies/tally-actions.ts", () => ({
  incrementTallyAction: vi.fn(unmocked("incrementTallyAction")),
  setTallyDayAction: vi.fn(unmocked("setTallyDayAction")),
}));
vi.mock("@/tallies/tally-store.ts", () => ({
  readQuestTallies: vi.fn(() => Promise.resolve(undefined)),
  readTallyQuests: vi.fn(() => Promise.resolve([])),
}));

vi.mock("@/tasks/task-store.ts", () => ({
  readTaskQuests: vi.fn(() => Promise.resolve([])),
}));

// Home reads the dates coming up and a quest's page its today. Tests of
// those pages supply their own answers; by default nothing is coming up
// and the quest's today is 30 November 2026.
vi.mock("@/lists/date-store.ts", () => ({
  readComingUp: vi.fn(() => Promise.resolve([])),
  readQuestToday: vi.fn(() => Promise.resolve("2026-11-30")),
}));

// Quests reads these. Tests of the page supply their own answers; by
// default the user has no quests, no Life yet and no task matches, and
// the page counts its words to the test's own time.
vi.mock("@/quests/quest-index-store.ts", () => ({
  readQuestEntries: vi.fn(() => Promise.resolve([])),
  readLife: vi.fn(() => Promise.resolve(undefined)),
  readFinderTime: vi.fn(() => Promise.resolve(new Date())),
}));
vi.mock("@/tasks/task-search-store.ts", () => ({
  searchTasks: vi.fn(() => Promise.resolve([])),
}));

// A quest's page reads its Zotero Collection lists and Zotero setup. Tests
// of those pages supply their own answers; by default a quest has no
// Zotero Collection lists and the user hasn't connected Zotero.
vi.mock("@/zotero/zotero-list-store.ts", () => ({
  readZoteroLists: vi.fn(() => Promise.resolve([])),
  readZoteroList: vi.fn(() => Promise.resolve(undefined)),
}));
vi.mock("@/zotero/zotero-connection.ts", () => ({
  readZoteroSetup: vi.fn(() => Promise.resolve({ kind: "not-connected" })),
}));
vi.mock("@/zotero/zotero-actions.ts", () => ({
  buryZoteroReferenceAction: vi.fn(unmocked("buryZoteroReferenceAction")),
  connectZoteroAction: vi.fn(unmocked("connectZoteroAction")),
  createZoteroListAction: vi.fn(unmocked("createZoteroListAction")),
  discardZoteroChangesAction: vi.fn(unmocked("discardZoteroChangesAction")),
  disconnectZoteroAction: vi.fn(unmocked("disconnectZoteroAction")),
  markZoteroReferenceAction: vi.fn(unmocked("markZoteroReferenceAction")),
  moveZoteroReferenceAction: vi.fn(unmocked("moveZoteroReferenceAction")),
  saveZoteroNoteAction: vi.fn(unmocked("saveZoteroNoteAction")),
  removeZoteroListAction: vi.fn(unmocked("removeZoteroListAction")),
  saveZoteroListSettingsAction: vi.fn(unmocked("saveZoteroListSettingsAction")),
  syncZoteroListAction: vi.fn(unmocked("syncZoteroListAction")),
}));

vi.mock("@/essays/essay-store.ts", () => ({
  readEssayExport: vi.fn(),
  readEssayOutline: vi.fn(),
  readParagraphEditor: vi.fn(),
}));

vi.mock("@/essays/essay-word-store.ts", () => ({
  readEssayTools: vi.fn(() => Promise.resolve(undefined)),
}));

vi.mock("@/essays/essay-actions.ts", () => ({
  changeOutlineAction: vi.fn(unmocked("changeOutlineAction")),
  removeEssayAction: vi.fn(unmocked("removeEssayAction")),
  saveParagraphAction: vi.fn(unmocked("saveParagraphAction")),
}));
