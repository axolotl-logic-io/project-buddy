import type { User } from "@/shared/contracts/accounts/user.ts";
import {
  addInvitee,
  addMember,
  addRemovedMember,
} from "../../support/grimoires/grimoire-members-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import {
  type ZoteroGrimoire,
  zoteroGrimoire,
} from "../../support/zotero/zotero-test-kit.ts";

async function sharedZoteroGrimoire(
  options: Parameters<typeof zoteroGrimoire>[1],
): Promise<{
  readonly quest: ZoteroGrimoire;
  readonly member: User;
  readonly outsiders: readonly User[];
}> {
  const [owner, member, invitee, removed, stranger] = await Promise.all([
    testUser(),
    testUser(),
    testUser(),
    testUser(),
    testUser(),
  ]);
  const quest = await zoteroGrimoire(owner, options);
  await addMember(owner, quest.questId, member);
  await addInvitee(owner, quest.questId, invitee);
  await addRemovedMember(owner, quest.questId, removed);
  return { quest, member, outsiders: [invitee, removed, stranger] };
}

export { sharedZoteroGrimoire };
