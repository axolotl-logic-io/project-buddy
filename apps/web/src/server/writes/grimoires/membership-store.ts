// Quest membership and quest invitations, stored in Postgres. A quest is
// open to its owner and its accepted members (src/server/infrastructure/db/owner-scope.ts).
// Anyone the quest is open to may invite people, see who is in it and
// remove a member or withdraw a pending invitation; no one can remove the
// owner, who is never a member row. A pending invitation opens nothing of
// the quest: only its invitee sees it, at the top of Quests, and only they accept or
// decline it, one quest at a time.
//
// Inviting an address with no account creates an invited account for it
// at once (src/server/writes/accounts/users-store.ts), and every later invitation to the
// address uses that account. Each invitation is emailed with an acceptance
// link of its own, which works for INVITATION_LINK_LIFETIME_DAYS and only
// once: following it signs the browser in as the invitee, completes an
// invited account's sign-up with the name they give, and accepts that one
// quest invitation.

import { and, eq, gt, inArray, ne, sql } from "drizzle-orm";
import {
  hashToken,
  newToken,
  TOKEN_FORMAT,
} from "@/server/auth/emailed-link.ts";
import type { SessionUser } from "@/server/auth/session-token.ts";
import {
  inTransaction,
  type Transaction,
} from "@/server/infrastructure/db/client.ts";
import {
  grimoireInvitationOpenTo,
  grimoireInvitationTo,
  grimoireMemberOpenTo,
  grimoireOpenTo,
} from "@/server/infrastructure/db/owner-scope.ts";
import { expireReads } from "@/server/infrastructure/db/read-cache.ts";
import {
  grimoireInvitations,
  grimoireMembers,
} from "@/server/infrastructure/db/tables/grimoire-members.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import {
  EmailFailure,
  type EmailProblem,
} from "@/server/infrastructure/email/email-failure.ts";
import { grimoireInvitationEmail } from "@/server/infrastructure/email/grimoire-invitation-email.ts";
import { sendEmail } from "@/server/infrastructure/email/send-email.ts";
import { logEmailFailure } from "@/server/infrastructure/errors/error-log.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import { countGrimoireInvitation } from "@/server/writes/accounts/rate-limits.ts";
import {
  completeSignUpIn,
  findOrInviteAccount,
  type SignUpDetails,
} from "@/server/writes/accounts/users-store.ts";
import { INVITATION_LINK_LIFETIME_DAYS } from "@/shared/contracts/grimoires/membership.ts";
import { displayName } from "@/shared/domain/accounts/display-name.ts";
import { normalizeEmail } from "@/shared/domain/accounts/email.ts";
import {
  type GrimoireId,
  parseGrimoireId,
  parseUserId,
  type UserId,
} from "@/shared/domain/ids.ts";
import { SIGN_IN_LINK_PATH } from "@/shared/domain/routes.ts";

const MS_PER_DAY = 86_400_000;

// What came of inviting an address to a quest:
// - invited: the invitation is pending and its link was emailed; a pending
//   invitation is sent again with a fresh link.
// - unsent: the invitation is pending but its email failed; inviting again
//   resends it.
// - in-quest: the address is the owner's or a member's; nothing changed.
// - limited: the inviter has sent too many invitations lately; nothing
//   changed. Only invitations that go out count, not refused requests.
// - not-found: the quest isn't open to the inviter.
type InviteResult =
  | { readonly kind: "invited" | "unsent" | "in-quest" }
  | { readonly kind: "limited" | "not-found" };

// What came of continuing from an acceptance link: the invitee to sign in
// and the quest they joined; or that an invited account needs a valid
// name first; or that the link no longer works.
type AcceptLinkResult =
  | {
      readonly kind: "accepted";
      readonly user: SessionUser;
      readonly questId: GrimoireId;
    }
  | { readonly kind: "needs-name" }
  | { readonly kind: "gone" };

// What inviteToQuest's transaction saved: a pending invitation with its
// new link, ready to email, or an answer with nothing to send.
type SavedInvitation =
  | {
      readonly kind: "pending";
      readonly inviteeId: UserId;
      readonly grimoireName: string;
      readonly invitedBy: string;
      // The owner's display name when someone else invites.
      readonly owner: string | undefined;
      // Whether the invitee's account is an invited one, not signed up.
      readonly invitedAccount: boolean;
      readonly token: string;
      readonly tokenHash: string;
    }
  | { readonly kind: "in-quest" | "not-found" | "limited" };

// The quest's name, inside tx, locked against concurrent invitations, if
// it is open to user.
async function lockedSharableGrimoire(
  tx: Transaction,
  user: UserId,
  questId: GrimoireId,
): Promise<{ readonly name: string; readonly ownerId: string } | undefined> {
  const [quest] = await tx
    .select({ name: quests.name, ownerId: quests.userId })
    .from(quests)
    .where(and(eq(quests.id, questId), grimoireOpenTo(user)))
    .for("no key update");
  return quest;
}

// Whether the normalized address is the account of the quest's owner or
// of one of its members, as viewer, whom the quest is open to, sees them.
// Looks the address up without creating an account for it.
async function isInGrimoire(
  tx: Transaction,
  viewer: UserId,
  {
    questId,
    ownerId,
    email,
  }: {
    readonly questId: GrimoireId;
    readonly ownerId: string;
    readonly email: string;
  },
): Promise<boolean> {
  const [account] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));
  if (account === undefined) {
    return false;
  }
  if (account.id === ownerId) {
    return true;
  }
  const [row] = await tx
    .select({ userId: grimoireMembers.userId })
    .from(grimoireMembers)
    .where(
      and(
        eq(grimoireMembers.questId, questId),
        eq(grimoireMembers.userId, account.id),
        grimoireMemberOpenTo(viewer),
      ),
    );
  return row !== undefined;
}

// The people on an invitation, read together within the transaction.
async function invitationAccounts(
  tx: Transaction,
  ids: {
    readonly inviter: UserId;
    readonly owner: typeof users.$inferSelect.id;
    readonly invitee: UserId;
  },
): Promise<{
  readonly invitedBy: string;
  readonly owner: string | undefined;
  readonly invitedAccount: boolean;
}> {
  const rows = await tx
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      accountState: users.accountState,
    })
    .from(users)
    .where(inArray(users.id, [ids.inviter, ids.owner, ids.invitee]));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const inviter = byId.get(ids.inviter);
  const invitee = byId.get(ids.invitee);
  let ownerName: string | undefined;
  if (ids.owner !== ids.inviter) {
    const owner = byId.get(ids.owner);
    ownerName = displayName(owner?.name ?? null, owner?.email ?? "");
  }
  return {
    invitedBy: displayName(inviter?.name ?? null, inviter?.email ?? ""),
    owner: ownerName,
    invitedAccount: invitee?.accountState === "invited",
  };
}

// Creates or replaces the pending invitation and its acceptance link.
async function savePendingInvitation(
  tx: Transaction,
  invitation: {
    readonly questId: GrimoireId;
    readonly inviteeId: UserId;
    readonly inviterId: UserId;
  },
  tokenHash: string,
  now: Date,
): Promise<void> {
  const linkExpiresAt = new Date(
    now.getTime() + INVITATION_LINK_LIFETIME_DAYS * MS_PER_DAY,
  );
  await tx
    .insert(grimoireInvitations)
    .values({ ...invitation, tokenHash, linkExpiresAt })
    .onConflictDoUpdate({
      target: [grimoireInvitations.questId, grimoireInvitations.inviteeId],
      set: { tokenHash, linkExpiresAt, inviterId: invitation.inviterId },
    });
}

// What to log an unsent invitation email as.
function emailProblem(error: unknown): EmailProblem {
  if (error instanceof EmailFailure) {
    const { problem } = error;
    return problem;
  }
  return "our-bug";
}

// Invites the address to the quest, as inviter, and emails the invitee an
// acceptance link at origin. Creates an invited account for an address
// with none. See InviteResult.
async function inviteToGrimoire(
  inviter: UserId,
  request: {
    readonly questId: GrimoireId;
    readonly email: string;
    readonly origin: string;
  },
  now: Date,
): Promise<InviteResult> {
  const { questId, origin } = request;
  const email = normalizeEmail(request.email);
  const saved = await withAppErrors("invite to quest", () =>
    inTransaction(async (tx): Promise<SavedInvitation> => {
      const quest = await lockedSharableGrimoire(tx, inviter, questId);
      if (quest === undefined) {
        return { kind: "not-found" };
      }
      if (
        await isInGrimoire(tx, inviter, {
          questId,
          ownerId: quest.ownerId,
          email,
        })
      ) {
        return { kind: "in-quest" };
      }
      // Only an invitation that would go out counts against the limit.
      if (!(await countGrimoireInvitation(tx, inviter, now))) {
        return { kind: "limited" };
      }
      const inviteeId = await findOrInviteAccount(tx, email);
      const token = newToken();
      const [tokenHash, accounts] = await Promise.all([
        hashToken(token),
        invitationAccounts(tx, {
          inviter,
          owner: quest.ownerId,
          invitee: inviteeId,
        }),
      ]);
      await savePendingInvitation(
        tx,
        { questId, inviteeId, inviterId: inviter },
        tokenHash,
        now,
      );
      return {
        kind: "pending",
        inviteeId,
        grimoireName: quest.name,
        ...accounts,
        token,
        tokenHash,
      };
    }),
  );
  if (saved.kind !== "pending") {
    return saved;
  }
  expireReads({ accounts: [saved.inviteeId], quests: [questId] });
  const url = new URL(SIGN_IN_LINK_PATH, origin);
  url.searchParams.set("token", saved.token);
  try {
    await sendEmail(
      grimoireInvitationEmail({
        to: email,
        url: url.href,
        grimoireName: saved.grimoireName,
        invitedBy: saved.invitedBy,
        owner: saved.owner,
        invitedAccount: saved.invitedAccount,
        idempotencyKey: `quest-invitation/${saved.tokenHash}`,
      }),
    );
  } catch (error) {
    logEmailFailure(emailProblem(error), "send quest invitation", error);
    return { kind: "unsent" };
  }
  return { kind: "invited" };
}

// Removes someone from the quest, as user: a member, user included, or a
// pending invitee, whose invitation is withdrawn. Answers whether anyone
// was removed. The owner, a stranger to the quest, or a quest not open to
// user removes no one. What a removed member wrote stays in the quest; a
// reply their message is waiting for stops, so anyone left can ask for it
// again.
async function removeFromGrimoire(
  user: UserId,
  request: { readonly questId: GrimoireId; readonly person: UserId },
): Promise<boolean> {
  const removed = await withAppErrors("remove from quest", () =>
    inTransaction(async (tx) => {
      if (
        (await lockedSharableGrimoire(tx, user, request.questId)) === undefined
      ) {
        return false;
      }
      const member = and(
        eq(grimoireMembers.questId, request.questId),
        eq(grimoireMembers.userId, request.person),
        grimoireMemberOpenTo(user),
      );
      const members = await tx
        .delete(grimoireMembers)
        .where(member)
        .returning({ userId: grimoireMembers.userId });
      const invitations = await tx
        .delete(grimoireInvitations)
        .where(
          and(
            eq(grimoireInvitations.questId, request.questId),
            eq(grimoireInvitations.inviteeId, request.person),
            grimoireInvitationOpenTo(user),
          ),
        )
        .returning({ id: grimoireInvitations.id });
      return members.length + invitations.length > 0;
    }),
  );
  if (removed) {
    expireReads({ accounts: [request.person], quests: [request.questId] });
  }
  return removed;
}

// Accepts invitee's pending invitation to the quest inside tx, making them
// a member; answers whether there was one to accept. Their other
// invitations stay pending.
async function acceptInTransaction(
  tx: Transaction,
  invitee: UserId,
  questId: GrimoireId,
): Promise<boolean> {
  const accepted = await tx
    .delete(grimoireInvitations)
    .where(
      and(
        eq(grimoireInvitations.questId, questId),
        grimoireInvitationTo(invitee),
      ),
    )
    .returning({ id: grimoireInvitations.id });
  if (accepted.length === 0) {
    return false;
  }
  await tx
    .insert(grimoireMembers)
    .select(
      tx
        .select({
          questId: quests.id,
          userId: sql<string>`${invitee}::uuid`.as("user_id"),
          joinedAt: sql<Date>`now()`.as("joined_at"),
        })
        .from(quests)
        .where(and(eq(quests.id, questId), ne(quests.userId, invitee))),
    )
    .onConflictDoNothing();
  return true;
}

// Answers the user's pending invitation to the quest: accepting makes them
// a member, declining deletes it. Either way their other invitations stay
// pending. Answers whether there was an invitation to answer.
async function answerInvitation(
  user: UserId,
  questId: GrimoireId,
  accept: boolean,
): Promise<boolean> {
  const answered = await withAppErrors("answer quest invitation", () =>
    inTransaction(async (tx) => {
      if (accept) {
        return acceptInTransaction(tx, user, questId);
      }
      const declined = await tx
        .delete(grimoireInvitations)
        .where(
          and(
            eq(grimoireInvitations.questId, questId),
            grimoireInvitationTo(user),
          ),
        )
        .returning({ id: grimoireInvitations.id });
      return declined.length > 0;
    }),
  );
  // Either way the user's Pending is out of date when this is called:
  // expiring it also drops an invitation withdrawn or answered elsewhere.
  expireReads({ accounts: [user], quests: [questId] });
  return answered;
}

// Continues from the acceptance link holding the token: completes an
// invited account's sign-up with its details, accepts that one quest
// invitation, and answers the invitee to sign in. A signed-up invitee needs
// no details and keeps theirs. All or nothing.
async function acceptInvitationLink(
  token: string,
  now: Date,
  details: SignUpDetails,
): Promise<AcceptLinkResult> {
  if (!TOKEN_FORMAT.test(token)) {
    return { kind: "gone" };
  }
  const tokenHash = await hashToken(token);
  const result = await withAppErrors("accept invitation link", () =>
    inTransaction(async (tx): Promise<AcceptLinkResult> => {
      const [row] = await tx
        .select({
          questId: grimoireInvitations.questId,
          inviteeId: grimoireInvitations.inviteeId,
        })
        .from(grimoireInvitations)
        .where(
          and(
            eq(grimoireInvitations.tokenHash, tokenHash),
            gt(grimoireInvitations.linkExpiresAt, now),
          ),
        )
        .for("update");
      const questId = parseGrimoireId(row?.questId ?? "");
      const inviteeId = parseUserId(row?.inviteeId ?? "");
      if (questId === undefined || inviteeId === undefined) {
        return { kind: "gone" };
      }
      if ((await completeSignUpIn(tx, inviteeId, details)) === undefined) {
        return { kind: "needs-name" };
      }
      await acceptInTransaction(tx, inviteeId, questId);
      const [account] = await tx
        .select({ sessionEpoch: users.sessionEpoch })
        .from(users)
        .where(eq(users.id, inviteeId));
      if (account === undefined) {
        return { kind: "gone" };
      }
      return {
        kind: "accepted",
        user: { id: inviteeId, sessionEpoch: account.sessionEpoch },
        questId,
      };
    }),
  );
  if (result.kind === "accepted") {
    expireReads({ accounts: [result.user.id], quests: [result.questId] });
  }
  return result;
}

export type { InviteResult };
export {
  acceptInvitationLink,
  answerInvitation,
  inviteToGrimoire,
  removeFromGrimoire,
};
