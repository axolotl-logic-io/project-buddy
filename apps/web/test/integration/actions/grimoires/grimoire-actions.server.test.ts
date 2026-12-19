// Starting quests, in the test database: what New quest makes from a name
// and an optional Why, as the stores give it to the pages.

import { describe, expect, test } from "vitest";
import { startGrimoireAction } from "@/actions/grimoires/grimoire-actions.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import { listGrimoires } from "@/server/writes/grimoires/store.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import { GRIMOIRE_NAME_MAX_LENGTH } from "@/shared/domain/grimoires/grimoire-name.ts";
import {
  GRIMOIRES_COPY,
  NEW_GRIMOIRE_COPY,
} from "@/shared/presentation/copy/grimoires.ts";
import { requireTestCondition } from "../../../support/test-condition.ts";
import { testData } from "../../../support/test-database/data-test-kit.ts";
import { testUser } from "../../../support/test-database/user-test-kit.ts";
import { expectRedirect } from "../../test-database/navigation-test-kit.ts";
import { signIn } from "../../test-database/session-test-kit.ts";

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

async function startGrimoire(
  user: User,
  request: StartRequest,
): Promise<Grimoire> {
  const starting = startGrimoireAction(request);
  const [outcome] = await Promise.allSettled([starting]);
  const [quest] = await listGrimoires(user.id);
  if (quest === undefined) {
    throw new Error("No quest was created", { cause: outcome });
  }
  await expectRedirect(() => starting, `/grimoires/${quest.id}`);
  return quest;
}

describe("use_case_view_library", () => {
  test("their quests are listed newest first", async () => {
    const user = await testUser();
    const data = testData(user);
    const older = await data.quest();
    const newer = await data.quest();

    expect((await listGrimoires(user.id)).map(({ id }) => id)).toStrictEqual([
      newer.id,
      older.id,
    ]);
  });
});

describe("use_case_new_grimoire", () => {
  test("opens its quest with the starting scrolls", async () => {
    const user = await testUser();
    await signIn(user);

    const started = await startGrimoire(user, startRequest("Learn Spanish"));

    expect(started).toMatchObject({
      name: "Learn Spanish",
      status: "active",
      life: false,
    });
    expect(
      (await readPassages(user.id, started.id)).map(({ name, type }) => ({
        name,
        type,
      })),
    ).toStrictEqual([
      { name: "Tasks", type: "task" },
      { name: "Ideas", type: "plain" },
      { name: "Prophecies", type: "date" },
    ]);
  });

  test("keeps the optional Why, trimmed, as its starting context", async () => {
    const user = await testUser();
    await signIn(user);

    const started = await startGrimoire(
      user,
      startRequest("Knit", { motivation: "  Make time for myself.  " }),
    );

    expect(started.startingContext).toBe("Make time for myself.");
  });

  test("without a Why, its starting context is empty", async () => {
    const user = await testUser();
    await signIn(user);

    const started = await startGrimoire(user, startRequest("Knit"));

    expect(started.startingContext).toBe("");
  });

  test("each start is a quest of its own", async () => {
    const user = await testUser();
    await signIn(user);

    const first = await startGrimoire(user, startRequest("Learn Spanish"));
    const second = await startGrimoire(user, startRequest("Learn Spanish"));

    expect(second.id).not.toBe(first.id);
    await expect(listGrimoires(user.id)).resolves.toHaveLength(2);
  });

  test("a concurrent duplicate submission creates one quest", async () => {
    const user = await testUser();
    await signIn(user);
    const request = startRequest("Learn Spanish");

    const outcomes = await Promise.allSettled([
      startGrimoireAction(request),
      startGrimoireAction(request),
    ]);
    const saved = await listGrimoires(user.id);

    expect(saved).toHaveLength(1);

    const [quest] = saved;
    requireTestCondition(quest !== undefined, "No quest was created");

    expect(
      outcomes.filter(({ status }) => status === "fulfilled"),
    ).toStrictEqual([{ status: "fulfilled", value: NEW_GRIMOIRE_COPY.failed }]);

    const redirect = outcomes.find(({ status }) => status === "rejected");
    requireTestCondition(redirect?.status === "rejected", "No redirect");
    const reason: unknown = redirect.reason;
    requireTestCondition(reason instanceof Error, "No redirect error");
    await expectRedirect(
      () => Promise.reject(reason),
      `/grimoires/${quest.id}`,
    );

    const other = await testUser();
    await signIn(other);
    const otherGrimoire = await startGrimoire(other, request);

    expect(otherGrimoire.id).not.toBe(quest.id);
  });

  test("a request without a well-formed submission ID is refused", async () => {
    const user = await testUser();
    await signIn(user);

    await expect(
      startGrimoireAction({ ...startRequest("Knit"), submissionId: "quest-1" }),
    ).resolves.toBe(NEW_GRIMOIRE_COPY.invalid);
    await expect(listGrimoires(user.id)).resolves.toStrictEqual([]);
  });
});

describe("use_case_new_grimoire_without_name", () => {
  test("a name of only spaces asks for a name and makes nothing", async () => {
    const user = await testUser();
    await signIn(user);

    await expect(startGrimoireAction(startRequest("   "))).resolves.toBe(
      GRIMOIRES_COPY.needsName,
    );
    await expect(listGrimoires(user.id)).resolves.toStrictEqual([]);
  });
});

describe("use_case_new_grimoire_name_too_long", () => {
  test("a name longer than the limit is refused and makes nothing", async () => {
    const user = await testUser();
    await signIn(user);
    const name = "Fox ".repeat(GRIMOIRE_NAME_MAX_LENGTH);

    await expect(startGrimoireAction(startRequest(name))).resolves.toBe(
      GRIMOIRES_COPY.nameTooLong(GRIMOIRE_NAME_MAX_LENGTH),
    );
    await expect(listGrimoires(user.id)).resolves.toStrictEqual([]);
  });

  test("a name of exactly the limit, once trimmed, is made", async () => {
    const user = await testUser();
    await signIn(user);
    const name = "f".repeat(GRIMOIRE_NAME_MAX_LENGTH);

    const started = await startGrimoire(user, startRequest(`  ${name}  `));

    expect(started.name).toBe(name);
  });

  test("the limit counts UTF-16 code units, as the name field does, so a fox emoji counts as 2", async () => {
    const user = await testUser();
    await signIn(user);
    const atLimit = "🦊".repeat(GRIMOIRE_NAME_MAX_LENGTH / 2);

    await expect(
      startGrimoireAction(startRequest(`${atLimit}🦊`)),
    ).resolves.toBe(GRIMOIRES_COPY.nameTooLong(GRIMOIRE_NAME_MAX_LENGTH));
    await expect(listGrimoires(user.id)).resolves.toStrictEqual([]);

    const started = await startGrimoire(user, startRequest(atLimit));

    expect(started.name).toBe(atLimit);
  });
});
