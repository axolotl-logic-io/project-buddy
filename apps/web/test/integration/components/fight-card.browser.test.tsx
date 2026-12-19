import { FIGHT, FIGHT_VIEW, fightCardFixture } from "../../../stories/fixtures/components/fight-card.fixture.tsx";
import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeFightAction } from "@/actions/fights/fight-actions.ts";
import {
  FIGHT_ID,
} from "@/shared/domain/fights/fight.ts";
import { FIGHTS_COPY } from "@/shared/presentation/copy/fights.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { named } from "../../support/stable/named.ts";





describe("use_case_flee", () => {
  test("feedback and Undo belong to the fight that was fled", async () => {
    vi.mocked(changeFightAction).mockResolvedValueOnce({ kind: "saved" });
    const card = await render(fightCardFixture());
    await page.getByRole(...named("button", FIGHTS_COPY.flee)).click();

    const result = {
      fightId: FIGHT.id,
      monster: FIGHT.monster,
      outcome: "fled",
      experience: 0,
      health: 0,
    } as const;
    await card.rerender(
      fightCardFixture({ ...FIGHT_VIEW, fight: undefined, result }),
    );
    const status = page.getByRole("status").filter({
      hasText: FIGHTS_COPY.fled(FIGHT.monster.name),
    });
    const undo = page.getByRole(...named("button", PASSAGES_COPY.undo));

    await expect.element(status).toBeVisible();
    await expect.element(undo).toBeEnabled();

    const fight = {
      ...FIGHT,
      id: FIGHT_ID.parse("4c9f2361-9eb4-4397-9ae5-db5cef52582b"),
    };
    await card.rerender(fightCardFixture({ ...FIGHT_VIEW, fight }));

    await expect.element(status).not.toBeInTheDocument();

    await card.rerender(
      fightCardFixture({
        ...FIGHT_VIEW,
        fight: undefined,
        result: { ...result, fightId: fight.id, outcome: "slaying" },
      }),
    );

    await expect.element(undo).not.toBeInTheDocument();
  });
});
