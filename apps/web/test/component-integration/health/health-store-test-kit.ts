// For browser tests of pages that show health: a stand-in for
// src/health/health-store.ts, which a test file mounts with
//   vi.mock("@/health/health-store.ts", () => import("../health/health-store-test-kit.ts"));
// Every user's activity is MABEL_ACTIVITY: three days since their health
// began, with check-offs on time and late, additions, a completed quest
// and a new circle, three missed tasks each midnight and the same three at
// stake tonight. Journal, checked off this morning for yesterday, counts
// yesterday and reaches the new circle there. It heals when checked off.
// They stand at 91 health and 78 experience.

import { vi } from "vitest";
import { NO_EVENTS } from "@/experience/experience.ts";
import type {
  Activity,
  QuestRef,
  RecordedEvent,
  WatchedTask,
} from "@/health/health.ts";
import type * as store from "@/health/health-store.ts";
import {
  fixtureActivity,
  fixtureFight,
} from "../../support/fights-test-kit.ts";
import { listIdFixture, questIdFixture } from "../../support/id-fixtures.ts";

const LIFE: QuestRef = {
  id: questIdFixture("162f94f7-e88c-4978-bd9d-77d5703b3255"),
  name: "Life",
};
const SPANISH: QuestRef = {
  id: questIdFixture("2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d"),
  name: "Learn Spanish",
};

const NOW = new Date("2026-11-28T15:00:00Z");
const SINCE = new Date("2026-11-26T00:00:00Z");

function event(
  kind: RecordedEvent["event"],
  recordedAt: string,
  rest: Partial<RecordedEvent> = {},
): RecordedEvent {
  const at = new Date(recordedAt);
  return {
    event: kind,
    id: recordedAt,
    taskKey: rest.subject ?? "",
    gainedAt: at,
    recordedAt: at,
    timeZone: "UTC",
    quest: LIFE,
    subject: undefined,
    list: undefined,
    cadence: undefined,
    ...rest,
  };
}

function daily(text: string, done = false): WatchedTask {
  return {
    key: text,
    quest: LIFE,
    list: listIdFixture(),
    text,
    cadence: "daily",
    recurringSince: undefined,
    createdAt: new Date("2026-11-01T09:00:00Z"),
    timeZone: "UTC",
    watchedFrom: SINCE,
    done,
    checkOffs: [],
  };
}

const MABEL_ACTIVITY: Activity = fixtureActivity({
  now: NOW,
  since: SINCE,
  timeZone: "UTC",
  counts: {
    ...NO_EVENTS,
    adding: 60,
    "checking-off": 3,
    "completing-quests": 1,
  },
  fights: [fixtureFight(SINCE)],
  events: [
    event("checking-off", "2026-11-27T07:30:00Z", {
      subject: "Brush teeth",
      cadence: "daily",
    }),
    event("completing-quests", "2026-11-27T11:48:00Z", {
      quest: { ...LIFE, name: "Plan the allotment" },
    }),
    event("adding", "2026-11-27T12:02:00Z", {
      quest: SPANISH,
      subject: "la cosecha",
      list: "Vocabulary",
    }),
    event("adding", "2026-11-27T12:03:00Z", {
      quest: SPANISH,
      subject: "el huerto",
      list: "Vocabulary",
    }),
    event("checking-off", "2026-11-28T07:42:00Z", {
      subject: "Brush teeth",
      cadence: "daily",
    }),
    event("checking-off", "2026-11-28T09:05:00Z", {
      gainedAt: new Date("2026-11-27T12:00:00Z"),
      subject: "Journal",
      cadence: "daily",
    }),
  ],
  tasks: [daily("Floss"), daily("Take vitamins"), daily("Stretch")],
});

const readActivity = vi.fn<typeof store.readActivity>(() =>
  Promise.resolve(MABEL_ACTIVITY),
);
const readActivityNow = vi.fn<typeof store.readActivityNow>(() =>
  Promise.resolve(MABEL_ACTIVITY),
);

export { MABEL_ACTIVITY, readActivity, readActivityNow };
