// Multi-user quests made through the membership store, as on the Members tab
// and in invitations on Quests.
import { findUserByEmail, type User } from "@/accounts/users-store.ts";
import type { QuestId } from "@/ids.ts";
import {
  answerInvitation,
  type InviteResult,
  inviteToQuest,
  removeFromQuest,
} from "@/quests/membership-store.ts";
import {
  emailLinkToken,
  emailSentTo,
} from "../test-database/sign-in-link-test-kit.ts";

const SITE = "http://localhost:3494";

// Invites the address to the quest as inviter, now.
function invite(
  inviter: User,
  questId: QuestId,
  email: string,
): Promise<InviteResult> {
  return inviteToQuest(
    inviter.id,
    { questId, email, origin: SITE },
    new Date(),
  );
}

// Invites the address and reads the acceptance link from the delivered email.
async function emailedInvitationToken(
  inviter: User,
  questId: QuestId,
  email: string,
): Promise<string> {
  return emailLinkToken(
    await emailSentTo(email, () => invite(inviter, questId, email)),
  );
}

// The account the address has, which inviting it made if it had none.
async function accountOf(email: string): Promise<User> {
  const user = await findUserByEmail(email);
  if (user === undefined) {
    throw new Error(`${email} has no account`);
  }
  return user;
}

// Makes user an accepted member of the owner's quest, as inviting them and
// their accepting from Quests does.
async function addMember(
  owner: User,
  questId: QuestId,
  user: User,
): Promise<void> {
  const invited = await invite(owner, questId, user.email);
  if (invited.kind !== "invited") {
    throw new Error(`Inviting a member answered ${invited.kind}`);
  }
  if (!(await answerInvitation(user.id, questId, true))) {
    throw new Error("The member's invitation wasn't accepted");
  }
}

// Leaves user with a pending invitation to the owner's quest.
async function addInvitee(
  owner: User,
  questId: QuestId,
  user: User,
): Promise<void> {
  const invited = await invite(owner, questId, user.email);
  if (invited.kind !== "invited") {
    throw new Error(`Inviting answered ${invited.kind}`);
  }
}

// Makes user a member of the owner's quest, then removes them, as the
// owner's Remove does: a former member.
async function addRemovedMember(
  owner: User,
  questId: QuestId,
  user: User,
): Promise<void> {
  await addMember(owner, questId, user);
  if (!(await removeFromQuest(owner.id, { questId, person: user.id }))) {
    throw new Error("The member wasn't removed");
  }
}

export {
  accountOf,
  addInvitee,
  addMember,
  addRemovedMember,
  emailedInvitationToken,
  invite,
};
