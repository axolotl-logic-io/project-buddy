import { describe, expect, test, vi } from "vitest";
import { changeFightAction } from "@/fights/fight-actions.ts";
import { changeFight } from "@/health/health-store.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { requireUser, signInAs } from "../auth/current-user-test-kit.ts";

vi.mock(
  import("@/auth/current-user.ts"),
  () => import("../auth/current-user-test-kit.ts"),
);
vi.mock(import("@/health/health-store.ts"), () => ({
  changeFight: vi.fn<typeof changeFight>(),
}));

const QUEST_ID = "123e4567-e89b-42d3-a456-426614174000";
const FIGHT_ID = "123e4567-e89b-42d3-a456-426614174001";

describe("retired quest fight submissions", () => {
  test.each([
    {
      kind: "start",
      monster: "snooze-imp",
      quest: QUEST_ID,
    },
    {
      kind: "join",
      fight: FIGHT_ID,
      quest: QUEST_ID,
    },
  ])("rejects the old $kind request without writing", async (request) => {
    const user = await testUser();
    signInAs(user);

    await expect(changeFightAction(request)).resolves.toStrictEqual({
      kind: "problem",
      text: FIGHTS_COPY.unavailable,
    });
    expect(requireUser).toHaveBeenCalledWith();
    expect(changeFight).not.toHaveBeenCalled();
  });
});
