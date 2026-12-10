// The quest API and Server Actions check the session on every request. Both
// refuse a session signed out everywhere. A former member or invitee cannot
// read a quest they do not belong to.

import { describe, expect, test } from "vitest";
import { endEverySession } from "@/accounts/users-store.ts";
import { startQuestAction } from "@/app/(workspace)/quests/actions.ts";
import { GET as getQuest } from "@/app/api/v1/quests/[questId]/route.ts";
import { GET as listQuests } from "@/app/api/v1/quests/route.ts";
import { HTTP_STATUS } from "@/http-status.ts";
import { removeFromQuest } from "@/quests/membership-store.ts";
import { listQuests as questsOf } from "@/quests/store.ts";
import { SIGN_IN_PATH } from "@/routes.ts";
import { matching } from "../../support/matchers.mts";
import {
  addInvitee,
  addMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { expectRedirect } from "../test-database/navigation-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";
import { callApi } from "./api-test-kit.ts";

describe("a session signed out everywhere", () => {
  test("is refused by the API and by a Server Action", async () => {
    const user = await testUser();
    await signIn(user);

    expect((await callApi(listQuests, { params: {} })).status).toBe(
      HTTP_STATUS.ok,
    );

    await endEverySession(user.id);

    await expect(callApi(listQuests, { params: {} })).resolves.toStrictEqual({
      status: HTTP_STATUS.unauthorized,
      body: {
        error: matching.objectContaining({ code: "authorization_required" }),
      },
    });
    await expect(
      expectRedirect(
        () =>
          startQuestAction({ submissionId: crypto.randomUUID(), name: "Mine" }),
        SIGN_IN_PATH,
      ),
    ).resolves.toBeUndefined();
    await expect(questsOf(user.id)).resolves.toStrictEqual([]);
  });
});

describe("a shared quest's API", () => {
  test("a removed member finds the quest no longer", async () => {
    const [owner, member] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");
    await addMember(owner, quest.id, member);
    await signIn(member);
    const params = { questId: quest.id };

    expect((await callApi(getQuest, { params })).status).toBe(HTTP_STATUS.ok);

    await removeFromQuest(owner.id, { questId: quest.id, person: member.id });

    await expect(callApi(getQuest, { params })).resolves.toStrictEqual({
      status: HTTP_STATUS.notFound,
      body: { error: matching.objectContaining({ code: "not_found" }) },
    });
  });

  test("a person only invited finds the quest not yet", async () => {
    const [owner, invitee] = [await testUser(), await testUser()];
    const quest = await testData(owner).quest("Fox den");
    await addInvitee(owner, quest.id, invitee);
    await signIn(invitee);

    await expect(
      callApi(getQuest, { params: { questId: quest.id } }),
    ).resolves.toStrictEqual({
      status: HTTP_STATUS.notFound,
      body: { error: matching.objectContaining({ code: "not_found" }) },
    });
  });
});
