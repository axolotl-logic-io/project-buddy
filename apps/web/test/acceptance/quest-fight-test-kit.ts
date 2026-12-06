import type { Locator, Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { saveTimeZone, type User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { listItems } from "@/db/tables/lists.ts";
import { questMembers } from "@/db/tables/quest-members.ts";
import type { Monster } from "@/fights/monsters.ts";
import { type ListItem, writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import type { Quest } from "@/quests/store.ts";
import {
  addDays,
  type Cadence,
  type LocalDate,
  localDate,
  startOfDate,
} from "@/streaks/streaks.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { BURNOUT_WISP } from "../support/fights-test-kit.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { named } from "../support/stable/named.ts";
import {
  checkOffAt,
  taskIdentity,
} from "../support/test-database/check-off-test-kit.ts";
import {
  noonZone,
  testDatabaseTime,
} from "../support/test-database/clock-test-kit.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";

const DAILY: Cadence = "daily";
const QUEST = "Thesis";
const TASK = "Write 500 words";
const MORNING_HOUR = 8;
const HOUR = 3_600_000;
const HISTORY_DAYS = 12;

interface Thesis {
  readonly owner: User;
  readonly member: User;
  readonly quest: Quest;
  readonly task: ListItem & { readonly taskNumber: number };
  readonly today: LocalDate;
  readonly timeZone: string;
}

function daysAgo({ today, timeZone }: Thesis, days: number, hour = 0): Date {
  return new Date(
    startOfDate(addDays(today, -days), timeZone).getTime() + hour * HOUR,
  );
}

async function thesis(
  owner: User,
  member: User,
  data: TestData,
): Promise<Thesis> {
  const now = await testDatabaseTime();
  const timeZone = noonZone(now);
  await saveTimeZone(owner.id, timeZone);
  await saveTimeZone(member.id, timeZone);
  const quest = await data.quest(QUEST);
  const path = (await readLists(owner.id, quest.id)).at(0);
  const task = await data.task(quest, TASK);
  if (path === undefined || task.taskNumber === null) {
    throw new Error("Thesis needs a task in its Tasks list");
  }
  const setup = {
    owner,
    member,
    quest,
    task: { ...task, taskNumber: task.taskNumber },
    today: localDate(now, timeZone),
    timeZone,
  };
  await writeListContents(owner.id, quest.id, path.id, {
    kind: "recurring",
    id: task.id,
    cadence: DAILY,
  });
  await addMember(owner, quest.id, member);
  const began = daysAgo(setup, HISTORY_DAYS);
  await getDb()
    .update(listItems)
    .set({ createdAt: began, recurringSince: began })
    .where(eq(listItems.id, task.id));
  await getDb()
    .update(questMembers)
    .set({ joinedAt: began })
    .where(eq(questMembers.questId, quest.id));
  return setup;
}

function openThesis(page: Page, user: User, { quest }: Thesis): Promise<void> {
  return logIn(page, user, `/quests/${quest.id}`);
}

function checkOff(page: Page): Locator {
  const task = page
    .getByRole("listitem")
    .filter({ has: page.getByText(TASK, { exact: true }) });
  return task.getByRole(...named("checkbox", LISTS_COPY.checkOff));
}

async function fighting(
  setup: Thesis,
  days = 0,
  monster: Monster = BURNOUT_WISP,
): Promise<void> {
  await seedFight(setup.owner, monster.id, daysAgo(setup, days, 1), {
    quest: setup.quest.id,
    members: [setup.member],
  });
}

async function seedThesisHits(setup: Thesis, hits: number): Promise<void> {
  await checkOffAt(
    setup.owner,
    setup.quest,
    { id: setup.task.id, number: setup.task.taskNumber },
    ...Array.from({ length: hits }, (_, index) => ({
      at: daysAgo(setup, hits - index, MORNING_HOUR),
      timeZone: setup.timeZone,
      cadence: DAILY,
    })),
  );
}

async function seedErrandHits(
  setup: Thesis,
  data: TestData,
  hits: number,
): Promise<void> {
  const { owner, quest, timeZone } = setup;
  const at = daysAgo(setup, 0, MORNING_HOUR);
  const errands = Array.from(
    { length: hits },
    (_, index) => `Errand ${index + 1}`,
  );
  await errands.reduce(async (previous, text): Promise<void> => {
    await previous;
    const task = await data.task(quest, text);
    await getDb()
      .update(listItems)
      .set({ createdAt: at })
      .where(eq(listItems.id, task.id));
    await checkOffAt(owner, quest, taskIdentity(task), { at, timeZone });
  }, Promise.resolve());
}

export type { Thesis };
export {
  checkOff,
  daysAgo,
  fighting,
  openThesis,
  QUEST,
  seedErrandHits,
  seedThesisHits,
  TASK,
  thesis,
};
