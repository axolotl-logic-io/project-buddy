import type { Locator, Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { saveTimeZone, type User } from "@/accounts/users-store.ts";
import { periodName } from "@/components/calendar-days.ts";
import { getDb } from "@/db/client.ts";
import { listItems } from "@/db/tables/lists.ts";
import type { ListId } from "@/lists/list.ts";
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
import { HOME_COPY } from "@/ui/copy/home.ts";
import { SNOOZE_IMP } from "../support/fights-test-kit.ts";
import { named } from "../support/stable/named.ts";
import {
  checkOffAt,
  taskIdentity,
} from "../support/test-database/check-off-test-kit.ts";
import {
  NOON,
  testDatabaseTime,
  zoneAt,
} from "../support/test-database/clock-test-kit.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";

const HOUR = 3_600_000;
const WEEK = 7;
const PAST_HIT_HOUR = 8;
const RECURRING_CADENCE: Cadence = "daily";
const STRETCH = "Stretch";
const BANK = "Call the bank";

interface Life {
  readonly account: User;
  readonly quest: Quest;
  readonly stretch: ListItem;
  readonly bank: ListItem;
  readonly tasksId: ListId;
  readonly today: LocalDate;
  readonly timeZone: string;
}

function daysAgo({ today, timeZone }: Life, days: number, hour = 0): Date {
  return new Date(
    startOfDate(addDays(today, -days), timeZone).getTime() + hour * HOUR,
  );
}

// The account's quest Life with the daily task Stretch, added a week ago,
// and the one-off task Call the bank, in the account's time zone, where
// the hour is about hour now.
async function life(account: User, data: TestData, hour = NOON): Promise<Life> {
  const now = await testDatabaseTime();
  const timeZone = zoneAt(now, hour);
  await saveTimeZone(account.id, timeZone);
  const quest = await data.quest("Life");
  const stretch = await data.task(quest, STRETCH);
  const bank = await data.task(quest, BANK);
  const tasks = (await readLists(account.id, quest.id)).at(0);
  if (tasks === undefined) {
    throw new Error("Life has no Tasks list");
  }
  await writeListContents(account.id, quest.id, tasks.id, {
    kind: "recurring",
    id: stretch.id,
    cadence: "daily",
  });
  const setup = {
    account,
    quest,
    stretch,
    bank,
    tasksId: tasks.id,
    today: localDate(now, timeZone),
    timeZone,
  };
  const added = daysAgo(setup, WEEK);
  await getDb()
    .update(listItems)
    .set({ createdAt: added, recurringSince: added })
    .where(eq(listItems.id, stretch.id));
  return setup;
}

async function seedHits(
  setup: Life,
  hits: number,
  includesToday = false,
): Promise<void> {
  const { account, quest, stretch, timeZone } = setup;
  let firstDay = hits;
  if (includesToday) {
    firstDay -= 1;
  }
  const moments = Array.from({ length: hits }, (_, index) => ({
    at: daysAgo(setup, firstDay - index, PAST_HIT_HOUR),
    timeZone,
    cadence: RECURRING_CADENCE,
  }));
  await checkOffAt(account, quest, taskIdentity(stretch), ...moments);
}

async function seedWounds(setup: Life, missed: number): Promise<void> {
  const startedAt = daysAgo(setup, missed + 2);
  await getDb()
    .update(listItems)
    .set({ createdAt: startedAt, recurringSince: startedAt })
    .where(eq(listItems.id, setup.stretch.id));
  await seedFight(setup.account, SNOOZE_IMP.id, startedAt, {
    fledAt: daysAgo(setup, 2),
  });
}

function stretchSquare(page: Page, setup: Life, days = 0): Locator {
  const period = periodName("daily", addDays(setup.today, -days));
  return page.getByRole(...named("button", HOME_COPY.square(STRETCH, period)));
}

export type { Life };
export { BANK, daysAgo, life, STRETCH, seedHits, seedWounds, stretchSquare };
