import type { User } from "@/accounts/users-store.ts";
import {
  addInvitee,
  addMember,
  addRemovedMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import {
  type ZoteroQuest,
  zoteroQuest,
} from "../../support/zotero/zotero-test-kit.ts";

async function sharedZoteroQuest(
  options: Parameters<typeof zoteroQuest>[1],
): Promise<{
  readonly quest: ZoteroQuest;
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
  const quest = await zoteroQuest(owner, options);
  await addMember(owner, quest.questId, member);
  await addInvitee(owner, quest.questId, invitee);
  await addRemovedMember(owner, quest.questId, removed);
  return { quest, member, outsiders: [invitee, removed, stranger] };
}

export { sharedZoteroQuest };
