// Quest invitations whose acceptance link a server test reads from the
// email the invitation sent.
import type { User } from "@/accounts/users-store.ts";
import type { QuestId } from "@/ids.ts";
import { invite } from "../../support/quests/quest-members-test-kit.ts";
import {
  emailLinkToken,
  emailSentTo,
} from "../test-database/sign-in-link-test-kit.ts";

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

export { emailedInvitationToken };
