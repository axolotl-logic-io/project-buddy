import { describe, expect, test } from "vitest";
import { bestiaryOf } from "@/shared/domain/fights/bestiary.ts";
import type { Monster, MonsterId } from "@/shared/domain/fights/monsters.ts";
import {
  fixtureMonster,
  GHOUL,
  SKELETON,
} from "../../support/fights-test-kit.ts";

const ROSTER_COUNT = 6;
const CIRCLE_FIVE = 5;
const SLAYING_DATE = new Date("2026-12-02T12:00:00Z");
const REVENANT = fixtureMonster("revenant");

function slayings(
  monster: Monster,
  count: number,
): Parameters<typeof bestiaryOf>[0] {
  return Array.from({ length: count }, () => ({
    at: SLAYING_DATE,
    monster,
  }));
}

describe("Bestiary mastery", () => {
  const cases: readonly {
    readonly monster: Monster;
    readonly count: number;
    readonly mastery: number;
  }[] = [
    { monster: SKELETON, count: 3, mastery: 3 },
    { monster: GHOUL, count: 9, mastery: 9 },
    { monster: GHOUL, count: 10, mastery: 10 },
    { monster: GHOUL, count: 12, mastery: 10 },
    { monster: REVENANT, count: 1, mastery: 1 },
  ];

  test.each(cases)(
    "shows $mastery progress for $count slayings of $monster.name",
    ({ monster, count, mastery }) => {
      const bestiary = bestiaryOf(slayings(monster, count), CIRCLE_FIVE, "UTC");

      expect(
        bestiary.rows.find((row) => row.monster.id === monster.id),
      ).toMatchObject({
        mastery,
        slayings: { count },
      });
    },
  );

  const unslain: readonly {
    readonly monster: MonsterId;
    readonly mastery: number | undefined;
  }[] = [
    { monster: "skeleton", mastery: 0 },
    { monster: "ghoul", mastery: undefined },
  ];

  test.each(unslain)(
    "shows $mastery progress for an unslain $monster",
    ({ monster, mastery }) => {
      const bestiary = bestiaryOf([], CIRCLE_FIVE, "UTC");

      expect(
        bestiary.rows.find((row) => row.monster.id === monster),
      ).toMatchObject({
        mastery,
        slayings: undefined,
      });
    },
  );
});

describe("Bestiary roster", () => {
  test.each([
    { circle: 1, unlocked: ["skeleton"] },
    { circle: 5, unlocked: ["skeleton"] },
    { circle: 6, unlocked: ["skeleton", "ghoul"] },
    { circle: 11, unlocked: ["skeleton", "ghoul", "draugr"] },
    { circle: 16, unlocked: ["skeleton", "ghoul", "draugr", "revenant"] },
    {
      circle: 21,
      unlocked: ["skeleton", "ghoul", "draugr", "revenant", "wraith"],
    },
    {
      circle: 26,
      unlocked: ["skeleton", "ghoul", "draugr", "revenant", "wraith", "lich"],
    },
  ])(
    "unlocks the expected roster at circle $circle",
    ({ circle, unlocked }) => {
      const bestiary = bestiaryOf([], circle, "UTC");

      expect(bestiary.rows).toHaveLength(ROSTER_COUNT);
      expect(
        bestiary.rows
          .filter(({ locked }) => !locked)
          .map(({ monster }) => monster.id),
      ).toStrictEqual(unlocked);
    },
  );
});
