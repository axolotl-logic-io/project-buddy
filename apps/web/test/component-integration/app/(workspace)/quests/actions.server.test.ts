// Starting quests, in the test database: what New quest makes from a name
// and an optional Why, as the stores give it to the pages.

import { describe, expect, test } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import { startQuestAction } from "@/app/(workspace)/quests/actions.ts";
import { readLists } from "@/lists/list-store.ts";
import { listPerformances } from "@/performances/performance-store.ts";
import { QUEST_NAME_MAX_LENGTH } from "@/quests/quest-name.ts";
import { listQuests, type Quest } from "@/quests/store.ts";
import { NEW_QUEST_COPY, QUESTS_COPY } from "@/ui/copy/quests.ts";
import { requireTestCondition } from "../../../../support/test-condition.ts";
import { testData } from "../../../../support/test-database/data-test-kit.ts";
import { testUser } from "../../../../support/test-database/user-test-kit.ts";
import { expectRedirect } from "../../../test-database/navigation-test-kit.ts";
import { signIn } from "../../../test-database/session-test-kit.ts";

interface StartRequest {
  readonly submissionId: string;
  readonly name: string;
  readonly templateId: string;
  readonly motivation?: string;
}

function startRequest(
  name: string,
  others: Partial<Record<"motivation", string>> = {},
): StartRequest {
  return {
    submissionId: crypto.randomUUID(),
    name,
    templateId: "starter",
    ...others,
  };
}

async function startQuest(user: User, request: StartRequest): Promise<Quest> {
  const starting = startQuestAction(request);
  const [outcome] = await Promise.allSettled([starting]);
  const [quest] = await listQuests(user.id);
  if (quest === undefined) {
    throw new Error("No quest was created", { cause: outcome });
  }
  await expectRedirect(() => starting, `/quests/${quest.id}`);
  return quest;
}

describe("use_case_view_quests", () => {
  test("their quests are listed newest first", async () => {
    const user = await testUser();
    const data = testData(user);
    const older = await data.quest();
    const newer = await data.quest();

    expect((await listQuests(user.id)).map(({ id }) => id)).toStrictEqual([
      newer.id,
      older.id,
    ]);
  });
});

describe("use_case_new_quest", () => {
  test("opens its quest without an active performance", async () => {
    const user = await testUser();
    await signIn(user);

    const started = await startQuest(user, startRequest("Learn Spanish"));

    expect(started).toMatchObject({
      name: "Learn Spanish",
      status: "active",
      life: false,
    });
    await expect(listPerformances(user.id, started.id)).resolves.toStrictEqual(
      [],
    );
    expect(
      (await readLists(user.id, started.id)).map(({ name, type }) => ({
        name,
        type,
      })),
    ).toStrictEqual([
      { name: "Tasks", type: "task" },
      { name: "Ideas", type: "plain" },
      { name: "Dates", type: "date" },
    ]);
  });

  test("keeps the optional Why, trimmed, as its starting context", async () => {
    const user = await testUser();
    await signIn(user);

    const started = await startQuest(
      user,
      startRequest("Knit", { motivation: "  Make time for myself.  " }),
    );

    expect(started.startingContext).toBe("Make time for myself.");
  });

  test("without a Why, its starting context is empty", async () => {
    const user = await testUser();
    await signIn(user);

    const started = await startQuest(user, startRequest("Knit"));

    expect(started.startingContext).toBe("");
  });

  test("each start is a quest of its own", async () => {
    const user = await testUser();
    await signIn(user);

    const first = await startQuest(user, startRequest("Learn Spanish"));
    const second = await startQuest(user, startRequest("Learn Spanish"));

    expect(second.id).not.toBe(first.id);
    await expect(listQuests(user.id)).resolves.toHaveLength(2);
  });

  test("a concurrent duplicate submission creates one quest", async () => {
    const user = await testUser();
    await signIn(user);
    const request = startRequest("Learn Spanish");

    const outcomes = await Promise.allSettled([
      startQuestAction(request),
      startQuestAction(request),
    ]);
    const saved = await listQuests(user.id);

    expect(saved).toHaveLength(1);

    const [quest] = saved;
    requireTestCondition(quest !== undefined, "No quest was created");

    expect(
      outcomes.filter(({ status }) => status === "fulfilled"),
    ).toStrictEqual([{ status: "fulfilled", value: NEW_QUEST_COPY.failed }]);

    const redirect = outcomes.find(({ status }) => status === "rejected");
    requireTestCondition(redirect?.status === "rejected", "No redirect");
    const reason: unknown = redirect.reason;
    requireTestCondition(reason instanceof Error, "No redirect error");
    await expectRedirect(() => Promise.reject(reason), `/quests/${quest.id}`);

    const other = await testUser();
    await signIn(other);
    const otherQuest = await startQuest(other, request);

    expect(otherQuest.id).not.toBe(quest.id);
  });

  test("a request without a well-formed submission ID is refused", async () => {
    const user = await testUser();
    await signIn(user);

    await expect(
      startQuestAction({ ...startRequest("Knit"), submissionId: "quest-1" }),
    ).resolves.toBe(NEW_QUEST_COPY.invalid);
    await expect(listQuests(user.id)).resolves.toStrictEqual([]);
  });
});

describe("use_case_new_quest_without_name", () => {
  test("a name of only spaces asks for a name and makes nothing", async () => {
    const user = await testUser();
    await signIn(user);

    await expect(startQuestAction(startRequest("   "))).resolves.toBe(
      QUESTS_COPY.needsName,
    );
    await expect(listQuests(user.id)).resolves.toStrictEqual([]);
  });
});

describe("use_case_new_quest_name_too_long", () => {
  test("a name longer than the limit is refused and makes nothing", async () => {
    const user = await testUser();
    await signIn(user);
    const name = "Fox ".repeat(QUEST_NAME_MAX_LENGTH);

    await expect(startQuestAction(startRequest(name))).resolves.toBe(
      QUESTS_COPY.nameTooLong(QUEST_NAME_MAX_LENGTH),
    );
    await expect(listQuests(user.id)).resolves.toStrictEqual([]);
  });

  test("a name of exactly the limit, once trimmed, is made", async () => {
    const user = await testUser();
    await signIn(user);
    const name = "f".repeat(QUEST_NAME_MAX_LENGTH);

    const started = await startQuest(user, startRequest(`  ${name}  `));

    expect(started.name).toBe(name);
  });

  test("the limit counts UTF-16 code units, as the name field does, so a fox emoji counts as 2", async () => {
    const user = await testUser();
    await signIn(user);
    const atLimit = "🦊".repeat(QUEST_NAME_MAX_LENGTH / 2);

    await expect(startQuestAction(startRequest(`${atLimit}🦊`))).resolves.toBe(
      QUESTS_COPY.nameTooLong(QUEST_NAME_MAX_LENGTH),
    );
    await expect(listQuests(user.id)).resolves.toStrictEqual([]);

    const started = await startQuest(user, startRequest(atLimit));

    expect(started.name).toBe(atLimit);
  });
});
