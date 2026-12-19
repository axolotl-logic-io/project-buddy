// Quest invitations whose acceptance link a server test reads from the
// email the invitation sent.
import type { User } from "@/shared/contracts/accounts/user.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";
import { invite } from "../../support/grimoires/grimoire-members-test-kit.ts";
import {
  emailLinkToken,
  emailSentTo,
} from "../test-database/sign-in-link-test-kit.ts";

// Invites the address and reads the acceptance link from the delivered email.
async function emailedInvitationToken(
  inviter: User,
  questId: GrimoireId,
  email: string,
): Promise<string> {
  return emailLinkToken(
    await emailSentTo(email, () => invite(inviter, questId, email)),
  );
}

export { emailedInvitationToken };
