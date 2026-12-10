import { describe, expect, test } from "vitest";
import { readUserName } from "@/accounts/users-store.ts";
import { setNameAction } from "@/app/(workspace)/(standard)/profile/actions.ts";
import { newPerformanceId } from "@/ids.ts";
import { readLists } from "@/lists/list-store.ts";
import {
  PERFORMANCE_MESSAGE,
  sendMessage,
  startPerformance,
} from "@/performances/performance-store.ts";
import { saveRite } from "@/rites/rite-store.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { requireTestCondition } from "../../../../../support/test-condition.ts";
import { testData } from "../../../../../support/test-database/data-test-kit.ts";
import { testUser } from "../../../../../support/test-database/user-test-kit.ts";

import { signIn } from "../../../../test-database/session-test-kit.ts";

describe("set name", () => {
  test("use_case_set_name", async () => {
    const user = await testUser();
    const other = await testUser();
    const data = testData(user);
    const quest = await data.quest();
    const rite = await saveRite(user.id, {
      name: "Named replies",
      firstMessage: "Ready when you are.",
      replies: ["Hi {user}"],
      order: "random",
      loop: true,
      finalReply: "",
    });
    const [list] = await readLists(user.id, quest.id);
    requireTestCondition(
      rite !== undefined && list !== undefined,
      "The performance could not be prepared",
    );
    const performance = await startPerformance(user.id, quest.id, {
      id: newPerformanceId(),
      listId: list.id,
      riteId: rite.id,
    });
    requireTestCondition(
      performance !== undefined,
      "The performance could not start",
    );
    await signIn(user);
    const form = new FormData();
    form.set("name", "  Mabel ");
    form.set("userId", other.id);

    await expect(setNameAction({ kind: "idle" }, form)).resolves.toStrictEqual({
      kind: "saved",
    });
    await expect(readUserName(user.id)).resolves.toBe("Mabel");
    await expect(readUserName(other.id)).resolves.toBeUndefined();
    expect(
      (
        await sendMessage(
          user.id,
          quest.id,
          PERFORMANCE_MESSAGE.parse({
            id: crypto.randomUUID(),
            performanceId: performance.id,
            text: "An idea",
          }),
        )
      )?.reply,
    ).toBe("Hi Mabel");

    form.set("name", "{x}");

    await expect(setNameAction({ kind: "idle" }, form)).resolves.toStrictEqual({
      kind: "invalid",
      message: ACCOUNT_COPY.nameBraces,
    });
    await expect(readUserName(user.id)).resolves.toBe("Mabel");

    form.set("name", "");

    await expect(setNameAction({ kind: "idle" }, form)).resolves.toStrictEqual({
      kind: "invalid",
      message: ACCOUNT_COPY.nameRequired,
    });
    expect(
      (
        await sendMessage(
          user.id,
          quest.id,
          PERFORMANCE_MESSAGE.parse({
            id: crypto.randomUUID(),
            performanceId: performance.id,
            text: "Another idea",
          }),
        )
      )?.reply,
    ).toBe("Hi Mabel");
  });
});
