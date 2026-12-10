import type { QuestRef } from "@/fights/fight.ts";
import { MONSTERS, type Monster, type MonsterId } from "@/fights/monsters.ts";
import { type LocalDate, localDate } from "@/streaks/streaks.ts";

const MASTERY_SLAYINGS = 10;

interface Slaying {
  readonly at: Date;
  readonly monster: Monster;
  readonly quest: QuestRef | undefined;
  readonly questName: string | undefined;
}

interface BestiaryRecord {
  readonly count: number;
  readonly date: LocalDate;
  readonly quest: QuestRef | undefined;
  readonly questName: string | undefined;
}

interface BestiaryRow {
  readonly monster: Monster;
  readonly locked: boolean;
  readonly slayings: BestiaryRecord | undefined;
  readonly mastery: number | undefined;
}

interface Bestiary {
  readonly total: number;
  readonly rows: readonly BestiaryRow[];
}

// Summarize the reader's slayings in replay order.
function bestiaryOf(
  slayings: readonly Slaying[],
  circle: number,
  timeZone: string,
): Bestiary {
  const records = new Map<MonsterId, { count: number; latest: Slaying }>();
  for (const slaying of slayings) {
    const {
      monster: { id },
    } = slaying;
    records.set(id, {
      count: (records.get(id)?.count ?? 0) + 1,
      latest: slaying,
    });
  }
  return {
    total: slayings.length,
    rows: MONSTERS.filter(
      (monster) => monster.weakness !== undefined || records.has(monster.id),
    ).map((monster) => {
      const record = records.get(monster.id);
      let slain: BestiaryRecord | undefined;
      if (record !== undefined) {
        const { at, quest, questName } = record.latest;
        slain = {
          count: record.count,
          date: localDate(at, timeZone),
          quest,
          questName,
        };
      }
      const locked = monster.weakness !== undefined && monster.circle > circle;
      let mastery: number | undefined;
      if (!locked || slain !== undefined) {
        mastery = Math.min(MASTERY_SLAYINGS, slain?.count ?? 0);
      }
      return { monster, locked, slayings: slain, mastery };
    }),
  };
}

export type { Bestiary, BestiaryRecord, BestiaryRow };
export { bestiaryOf, MASTERY_SLAYINGS };
