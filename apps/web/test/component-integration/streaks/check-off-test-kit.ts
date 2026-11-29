// Check-offs saved at a given moment, for server tests that read at fixed
// instants. A check-off write stamps the database's clock, so a test that
// reads at a fixed instant saves its check-offs through here instead.
import { eq } from "drizzle-orm";
import type { User } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { events } from "@/db/tables/events.ts";
import { listItems } from "@/db/tables/lists.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { Quest } from "@/quests/store.ts";
import { localDate } from "@/streaks/streaks.ts";

// Saves a check-off of the task by the user at the moment, as checking it
// off then would: its event, gained then, and the task's check-off date,
// in the quest owner's time zone.
async function checkOffAt(
  user: User,
  quest: Quest,
  task: { readonly id: ListItem["id"]; readonly number: number },
  moment: { readonly at: Date; readonly timeZone: string },
): Promise<void> {
  const db = getDb();
  await db.insert(events).values({
    userId: user.id,
    event: "checking-off",
    questId: quest.id,
    source: String(task.number),
    gainedAt: moment.at,
    recordedAt: moment.at,
  });
  await db
    .update(listItems)
    .set({
      checkedOff: true,
      checkedOffOn: localDate(moment.at, moment.timeZone),
    })
    .where(eq(listItems.id, task.id));
}

export { checkOffAt };
