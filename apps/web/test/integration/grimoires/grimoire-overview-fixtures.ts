// A quest's overview as the quest page reads it: a task list, Tasks, with
// four open one-off tasks, one checked off and STREAK_QUEST's two recurring
// tasks, and a list of quick notes, Phrases, with one note. Both lists are
// pinned, Tasks first. mockQuestOverview supplies those scrolls and items.
import { vi } from "vitest";
import { readPassagePins } from "@/server/reads/passages/passage-pin-reads.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { readSpellsNow } from "@/server/reads/passages/spell-reads.ts";
import { readRecurringTasks } from "@/server/reads/streaks/streak-reads.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import {
  STREAK_GRIMOIRE,
  STREAK_PASSAGE_ID,
} from "../../../stories/fixtures/components/streak-grimoire.fixture.ts";

const TASKS: Passage = {
  id: STREAK_PASSAGE_ID,
  position: 0,
  name: "Tasks",
  type: "task",
  version: 0,
};

const PHRASES: Passage = {
  id: PASSAGE_ID.parse("c4d2e1f0-7a6b-4c5d-8e9f-0a1b2c3d4e5f"),
  position: 1,
  name: "Phrases",
  type: "quick-note",
  version: 0,
};

const ADDED = new Date("2026-11-20T09:00:00Z");
// The one-off tasks' numbers count on from the recurring tasks'.
let lastTaskNumber: number = STREAK_GRIMOIRE.tasks.length;

function item(id: string, text: string, checkedOff = false): Spell {
  return {
    id: SPELL_ID.parse(id),
    text,
    taskNumber: null,
    checkedOff,
    recurring: false,
    day: null,
    cadence: "daily",
    createdAt: ADDED,
  };
}

function task(id: string, text: string, checkedOff = false): Spell {
  lastTaskNumber += 1;
  return { ...item(id, text, checkedOff), taskNumber: lastTaskNumber };
}

const FIRST_TASK = task(
  "e3a1c8b0-5d1f-4a5e-9c2b-1f0e2d3c4b51",
  "Book the conversation class",
);
const SECOND_TASK = task(
  "e3a1c8b0-5d1f-4a5e-9c2b-1f0e2d3c4b52",
  "Write a postcard to Lucía about the market, the rain and the long bus ride home",
);
const THIRD_TASK = task(
  "e3a1c8b0-5d1f-4a5e-9c2b-1f0e2d3c4b53",
  "Learn the subjunctive",
);
const FOURTH_TASK = task(
  "e3a1c8b0-5d1f-4a5e-9c2b-1f0e2d3c4b54",
  "Watch a film without subtitles",
);
const DONE_TASK = task(
  "e3a1c8b0-5d1f-4a5e-9c2b-1f0e2d3c4b55",
  "Buy a dictionary",
  true,
);

const RECURRING_ITEMS: readonly Spell[] = STREAK_GRIMOIRE.tasks.map(
  ({ id, text, number, done, cadence, createdAt }) => ({
    id,
    text,
    taskNumber: number,
    checkedOff: done,
    recurring: true,
    cadence,
    day: null,
    createdAt,
  }),
);

const TASK_ITEMS: readonly Spell[] = [
  ...RECURRING_ITEMS,
  FIRST_TASK,
  SECOND_TASK,
  THIRD_TASK,
  FOURTH_TASK,
  DONE_TASK,
];

const PHRASE = item(
  "f1e2d3c4-b5a6-4978-8a1b-2c3d4e5f6a7b",
  "¿Me pones un café con leche?",
);

function mockGrimoireOverview(): void {
  vi.mocked(readPassages).mockResolvedValue([TASKS, PHRASES]);
  vi.mocked(readPassagePins).mockResolvedValue([
    { id: TASKS.id, row: null },
    { id: PHRASES.id, row: null },
  ]);
  vi.mocked(readSpellsNow).mockImplementation((_user, _grimoire, listId) => {
    if (listId === TASKS.id) {
      return Promise.resolve([...TASK_ITEMS]);
    }
    if (listId === PHRASES.id) {
      return Promise.resolve([PHRASE]);
    }
    return Promise.resolve([]);
  });
  vi.mocked(readRecurringTasks).mockResolvedValue([...STREAK_GRIMOIRE.tasks]);
}

export {
  DONE_TASK,
  FIRST_TASK,
  FOURTH_TASK,
  mockGrimoireOverview,
  PHRASES,
  TASKS,
};
