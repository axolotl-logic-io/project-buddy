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
const NOW = new Date("2026-11-28T15:00:00Z");
const SINCE = new Date("2026-11-26T00:00:00Z");

function checkOff(taskKey: string, when: string, period = when): RecordedEvent {
  const recordedAt = new Date(when);
  return {
    event: "checking-off",
    id: when,
    taskKey,
    gainedAt: new Date(period),
    recordedAt,
    timeZone: "UTC",
    quest: LIFE,
    cadence: "daily",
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
    checkOff("Brush teeth", "2026-11-27T07:30:00Z"),
    checkOff("Brush teeth", "2026-11-28T07:42:00Z"),
    checkOff("Journal", "2026-11-28T09:05:00Z", "2026-11-27T12:00:00Z"),
  ],
  tasks: [daily("Floss"), daily("Take vitamins"), daily("Stretch")],
});

const readActivityNow = vi.fn<typeof store.readActivityNow>(() =>
  Promise.resolve(MABEL_ACTIVITY),
);

export { MABEL_ACTIVITY, readActivityNow };
