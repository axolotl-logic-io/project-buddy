import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { FightCard } from "@/components/fight-card.tsx";
import { FIGHT_ID, type FightInProgress } from "@/fights/fight.ts";
import { changeFightAction } from "@/fights/fight-actions.ts";
import type { FightView } from "@/fights/fight-view.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { SKELETON } from "../../support/fights-test-kit.ts";
import { named } from "../../support/stable/named.ts";

const FIGHT: FightInProgress = {
  id: FIGHT_ID.parse("6a12f405-0462-4ef5-b12a-fdec8273ed22"),
  monster: SKELETON,
  hitPointsLeft: SKELETON.hitPoints,
  wordsToday: 0,
  checkOffsToday: 0,
  healingToday: 0,
  fighters: [],
  participating: true,
  defeated: false,
};

const VIEW: FightView = {
  fight: FIGHT,
  result: undefined,
  work: { recurring: 1, oneOff: 0, words: 0 },
  atStake: [],
  blockers: [],
};

describe("use_case_flee", () => {
  test("feedback and Undo belong to the fight that was fled", async () => {
    vi.mocked(changeFightAction).mockResolvedValueOnce({ kind: "saved" });
    const card = await render(<FightCard onHome={true} view={VIEW} />);
    await page.getByRole(...named("button", FIGHTS_COPY.flee)).click();

    const result = {
      fightId: FIGHT.id,
      monster: FIGHT.monster,
      quest: undefined,
      outcome: "fled",
      yours: "fled",
      experience: 0,
      health: 0,
    } as const;
    await card.rerender(
      <FightCard onHome={true} view={{ ...VIEW, fight: undefined, result }} />,
    );
    const status = page.getByRole("status").filter({
      hasText: FIGHTS_COPY.fled(FIGHT.monster.name),
    });
    const undo = page.getByRole(...named("button", LISTS_COPY.undo));

    await expect.element(status).toBeVisible();
    await expect.element(undo).toBeEnabled();

    const fight = {
      ...FIGHT,
      id: FIGHT_ID.parse("4c9f2361-9eb4-4397-9ae5-db5cef52582b"),
    };
    await card.rerender(<FightCard onHome={true} view={{ ...VIEW, fight }} />);

    await expect.element(status).not.toBeInTheDocument();

    await card.rerender(
      <FightCard
        onHome={true}
        view={{
          ...VIEW,
          fight: undefined,
          result: { ...result, fightId: fight.id, outcome: "slaying" },
        }}
      />,
    );

    await expect.element(undo).not.toBeInTheDocument();
  });
});
