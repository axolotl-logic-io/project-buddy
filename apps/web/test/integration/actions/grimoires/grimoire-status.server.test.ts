import { describe, expect, test } from "vitest";
import { changeGrimoireStatusAction } from "@/actions/grimoires/grimoire-actions.ts";
import { getGrimoire } from "@/server/reads/grimoires/grimoire-reads.ts";
import { changeGrimoireStatus } from "@/server/writes/grimoires/store.ts";
import { GRIMOIRE_STATUS_COPY } from "@/shared/presentation/copy/grimoire-status.ts";
import {
  addInvitee,
  addMember,
  addRemovedMember,
} from "../../../support/grimoires/grimoire-members-test-kit.ts";
import { testData } from "../../../support/test-database/data-test-kit.ts";
import { testUser } from "../../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../../test-database/read-cache-test-kit.ts";
import { signIn } from "../../test-database/session-test-kit.ts";

describe("quest status changes", () => {
  describe("use_case_delete_grimoire", () => {
    test("a member can delete a quest and the owner's reads update", async () => {
      expect.hasAssertions();

      const [owner, member] = await Promise.all([testUser(), testUser()]);
      const quest = await testData(owner).quest();
      const deletion = { questId: quest.id, status: "deleted" };
      await addMember(owner, quest.id, member);
      await signIn(member);

      await expect(
        writeExpiresRead(
          () => getGrimoire(owner.id, quest.id),
          async (): Promise<void> => {
            await expect(
              changeGrimoireStatusAction(deletion),
            ).resolves.toBeUndefined();
          },
        ),
      ).resolves.toBe(true);
      await expect(getGrimoire(owner.id, quest.id)).resolves.toMatchObject({
        status: "deleted",
      });
      await expect(getGrimoire(member.id, quest.id)).resolves.toMatchObject({
        status: "deleted",
      });
      await expect(
        changeGrimoireStatusAction(deletion),
      ).resolves.toBeUndefined();
    });
  });

  describe("use_case_restore_grimoire", () => {
    test("restoring makes the same quest active again", async () => {
      const owner = await testUser();
      const quest = await testData(owner).quest();
      await changeGrimoireStatus(owner.id, quest.id, "deleted");
      await signIn(owner);

      await expect(
        changeGrimoireStatusAction({ questId: quest.id, status: "active" }),
      ).resolves.toBeUndefined();
      await expect(getGrimoire(owner.id, quest.id)).resolves.toMatchObject({
        id: quest.id,
        status: "active",
      });
    });
  });

  test.each([
    ["pending invitee", addInvitee],
    ["removed member", addRemovedMember],
    ["stranger", (): Promise<void> => Promise.resolve()],
  ] as const)(
    "a %s cannot delete or restore another user's quest",
    async (_role, join) => {
      const [owner, outsider] = await Promise.all([testUser(), testUser()]);
      const quest = await testData(owner).quest();
      await join(owner, quest.id, outsider);
      await signIn(outsider);

      await expect(
        changeGrimoireStatusAction({ questId: quest.id, status: "deleted" }),
      ).resolves.toBe(GRIMOIRE_STATUS_COPY.failed);
      await expect(getGrimoire(owner.id, quest.id)).resolves.toMatchObject({
        status: "active",
      });

      await changeGrimoireStatus(owner.id, quest.id, "deleted");

      await expect(
        changeGrimoireStatusAction({ questId: quest.id, status: "active" }),
      ).resolves.toBe(GRIMOIRE_STATUS_COPY.failed);
      await expect(getGrimoire(owner.id, quest.id)).resolves.toMatchObject({
        status: "deleted",
      });
    },
  );
});
