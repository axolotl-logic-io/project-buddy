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
import { type Cadence, localDate } from "@/streaks/streaks.ts";

interface CheckOff {
  readonly at: Date;
  readonly timeZone: string;
  readonly cadence?: Cadence;
}

// The task as a check-off names it: its id and its number.
function taskIdentity(task: ListItem): {
  readonly id: ListItem["id"];
  readonly number: number;
} {
  if (task.taskNumber === null) {
    throw new Error("The fixture has no task number");
  }
  return { id: task.id, number: task.taskNumber };
}

// Saves check-offs in chronological order, with the last showing on the task.
async function checkOffAt(
  user: User,
  quest: Quest,
  task: { readonly id: ListItem["id"]; readonly number: number },
  ...moments: readonly CheckOff[]
): Promise<void> {
  const last = moments.at(-1);
  if (last === undefined) {
    return;
  }
  const db = getDb();
  await db.insert(events).values(
    moments.map((moment) => ({
      userId: user.id,
      event: "checking-off",
      checkOffCadence: moment.cadence,
      questId: quest.id,
      source: String(task.number),
      gainedAt: moment.at,
      recordedAt: moment.at,
    })),
  );
  await db
    .update(listItems)
    .set({
      checkedOff: true,
      checkedOffOn: localDate(last.at, last.timeZone),
    })
    .where(eq(listItems.id, task.id));
}

export { checkOffAt, taskIdentity };
