// Multi-user quests against the test database: inviting by email, which
// creates an invited account at once; joining by an invitation's link or
// from Quests, one quest at a time; what accepted members may do; and
// removing or leaving.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { continueSignInAction } from "@/actions/accounts/continue-sign-in.ts";
import { changeGrimoireStatusAction } from "@/actions/grimoires/grimoire-actions.ts";
import {
  answerInvitationAction,
  inviteToGrimoireAction,
  removeFromGrimoireAction,
} from "@/actions/grimoires/membership-actions.ts";
import { renameGrimoireAction } from "@/actions/grimoires/rename-grimoire-action.ts";
import SignInLinkPage from "@/app/login/link/page.tsx";
import { currentUser } from "@/server/auth/current-user.ts";
import { readEmailOutboxDir } from "@/server/infrastructure/env.ts";
import { readGrimoireEntries } from "@/server/reads/grimoires/grimoire-index-store.ts";
import { getGrimoire } from "@/server/reads/grimoires/grimoire-reads.ts";
import {
  listGrimoirePeople,
  listPendingGrimoires,
  readInvitationLink,
} from "@/server/reads/grimoires/membership-reads.ts";
import { readPassages } from "@/server/reads/passages/passage-reads.ts";
import {
  endEverySession,
  findUserByEmail,
  saveUserName,
} from "@/server/writes/accounts/users-store.ts";
import {
  answerInvitation,
  removeFromGrimoire,
} from "@/server/writes/grimoires/membership-store.ts";
import { listGrimoires } from "@/server/writes/grimoires/store.ts";
import { writePassageContents } from "@/server/writes/passages/spell-store.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import { INVITATIONS_PER_HOUR } from "@/shared/contracts/grimoires/membership.ts";
import { HOME_PATH } from "@/shared/domain/routes.ts";
import { GRIMOIRE_INVITATION_EMAIL_COPY } from "@/shared/presentation/copy/grimoire-members.ts";
import { LINK_PAGE_COPY } from "@/shared/presentation/copy/login.ts";
import { emailsTo } from "../../support/email/outbox-files.ts";
import {
  accountOf,
  addInvitee,
  addMember,
  invite,
} from "../../support/grimoires/grimoire-members-test-kit.ts";
import { matching } from "../../support/matchers.mts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import {
  testAddress,
  testUser,
} from "../../support/test-database/user-test-kit.ts";
import { spyOnErrorLog } from "../errors/error-log-spy.ts";
import { formOf } from "../test-database/form-test-kit.ts";
import { expectRedirect } from "../test-database/navigation-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";
import { signIn, signOut } from "../test-database/session-test-kit.ts";
import {
  emailedLoginToken,
  emailSentTo,
} from "../test-database/sign-in-link-test-kit.ts";
import { emailedInvitationToken } from "./grimoire-members-test-kit.ts";
import { grimoireShowsNotFound } from "./missing-grimoire-test-kit.tsx";

vi.mock(import("next/headers"), async () => {
  const { sessionCookies } = await import(
    "../test-database/session-test-kit.ts"
  );
  return {
    cookies: sessionCookies,
    headers: (): Promise<Headers> =>
      Promise.resolve(new Headers({ origin: "http://localhost:3494" })),
  };
});

// The acceptance link's continue form, with a name when given.
function continueForm(token: string, name?: string): FormData {
  const form = new FormData();
  form.set("token", token);
  if (name !== undefined) {
    form.set("name", name);
  }
  return form;
}

// The page an emailed link opens, as the browser's session sees it.
async function linkPageHtml(token: string): Promise<string> {
  return renderToStaticMarkup(
    await SignInLinkPage({
      params: Promise.resolve({}),
      searchParams: Promise.resolve({ token }),
    }),
  );
}

// How the quest with the id is shared, in a list of quests.
function sharingOf(quests: readonly Grimoire[], id: string): unknown {
  return quests.find((quest) => quest.id === id)?.sharing;
}

// A user who owns two quests.
async function ownerWithTwoGrimoires(): Promise<{
  readonly owner: Awaited<ReturnType<typeof testUser>>;
  readonly first: Awaited<ReturnType<ReturnType<typeof testData>["quest"]>>;
  readonly second: Awaited<ReturnType<ReturnType<typeof testData>["quest"]>>;
}> {
  const owner = await testUser();
  const data = testData(owner);
  const [first, second] = await Promise.all([data.quest(), data.quest()]);
  return { owner, first, second };
}

describe("use_case_invite_to_grimoire", () => {
  test("inviting an existing user keeps their account, name and sign-up", async () => {
    const [{ owner, first }, existing] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);

    await expect(
      invite(owner, first.id, existing.email),
    ).resolves.toStrictEqual({
      kind: "invited",
    });
    await expect(findUserByEmail(existing.email)).resolves.toStrictEqual(
      existing,
    );
    await expect(listPendingGrimoires(existing.id)).resolves.toMatchObject([
      { questId: first.id, name: first.name },
    ]);
  });

  test("inviting the owner or a member changes nothing", async () => {
    const [{ owner, first }, member] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    await addMember(owner, first.id, member);

    await expect(invite(owner, first.id, owner.email)).resolves.toStrictEqual({
      kind: "in-quest",
    });
    await expect(invite(member, first.id, member.email)).resolves.toStrictEqual(
      {
        kind: "in-quest",
      },
    );
  });

  test("a failed email keeps the invitation pending, logs the failure and resends on the next invite", async () => {
    expect.hasAssertions();

    const [{ owner, first }, user] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    const errorLog = spyOnErrorLog();
    const outbox = readEmailOutboxDir();
    // A regular file cannot serve as an outbox directory.
    vi.stubEnv("EMAIL_OUTBOX_DIR", import.meta.filename);
    try {
      await expect(invite(owner, first.id, user.email)).resolves.toStrictEqual({
        kind: "unsent",
      });
    } finally {
      vi.stubEnv("EMAIL_OUTBOX_DIR", outbox);
    }

    await expect(emailsTo(user.email)).resolves.toStrictEqual([]);
    expect(errorLog).toHaveBeenCalledWith(
      matching.stringContaining("send quest invitation"),
      matching.any(String),
    );
    await expect(listPendingGrimoires(user.id)).resolves.toMatchObject([
      { questId: first.id },
    ]);

    const message = await emailSentTo(user.email, async () => {
      await expect(invite(owner, first.id, user.email)).resolves.toStrictEqual({
        kind: "invited",
      });
    });

    expect(message.subject).toBe(
      GRIMOIRE_INVITATION_EMAIL_COPY.subject(first.name),
    );
  });

  test("a stranger and a pending invitee can't invite anyone", async () => {
    const [{ owner, first }, stranger, invitee] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
      testUser(),
    ]);
    await addInvitee(owner, first.id, invitee);

    await expect(
      Promise.all(
        [stranger, invitee].map((user) =>
          invite(user, first.id, testAddress()),
        ),
      ),
    ).resolves.toStrictEqual([{ kind: "not-found" }, { kind: "not-found" }]);
  });

  test("a pending invitation shows its address, never the account's name, until it is accepted", async () => {
    const [{ owner, first }, named] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    await saveUserName(named.id, "Pat Pending");
    await addInvitee(owner, first.id, named);

    const people = await listGrimoirePeople(owner.id, first.id);

    expect(people?.invited).toStrictEqual([
      { id: named.id, displayName: named.email, invitedAt: matching.any(Date) },
    ]);
    expect(JSON.stringify(people)).not.toContain("Pat Pending");

    await expect(answerInvitation(named.id, first.id, true)).resolves.toBe(
      true,
    );
    expect(
      (await listGrimoirePeople(owner.id, first.id))?.members,
    ).toStrictEqual([
      {
        id: named.id,
        displayName: "Pat Pending",
        joinedAt: matching.any(Date),
      },
    ]);
  });

  test("only invitations that go out count against the hourly limit", async () => {
    const [{ owner, first, second }, member] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    await addMember(owner, first.id, member);

    await expect(
      invite(member, second.id, testAddress()),
    ).resolves.toStrictEqual({
      kind: "not-found",
    });
    await expect(invite(member, first.id, owner.email)).resolves.toStrictEqual({
      kind: "in-quest",
    });

    const addresses = Array.from({ length: INVITATIONS_PER_HOUR }, () =>
      testAddress(),
    );

    await expect(
      Promise.all(
        addresses.map((address) => invite(member, first.id, address)),
      ),
    ).resolves.toStrictEqual(addresses.map(() => ({ kind: "invited" })));

    const late = testAddress();

    await expect(invite(member, first.id, late)).resolves.toStrictEqual({
      kind: "limited",
    });
    await expect(findUserByEmail(late)).resolves.toBeUndefined();
  });

  test("the email names the quest and, from a member, its owner, lists what is shared and says when an account was set aside", async () => {
    const [{ owner, first }, member, existing] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
      testUser(),
    ]);
    await Promise.all([
      saveUserName(owner.id, "Rowan Owner"),
      saveUserName(member.id, "Mika Member"),
    ]);
    await addMember(owner, first.id, member);
    const address = testAddress();

    const fromMember = await emailSentTo(address, () =>
      invite(member, first.id, address),
    );

    expect(fromMember.subject).toBe(
      GRIMOIRE_INVITATION_EMAIL_COPY.subject(first.name),
    );
    expect(fromMember.text).toContain(
      GRIMOIRE_INVITATION_EMAIL_COPY.intro({
        invitedBy: "Mika Member",
        owner: "Rowan Owner",
        grimoireName: first.name,
      }),
    );
    expect(fromMember.text).toContain(
      GRIMOIRE_INVITATION_EMAIL_COPY.notExpected,
    );

    const fromOwner = await emailSentTo(existing.email, () =>
      invite(owner, first.id, existing.email),
    );

    expect(fromOwner.text).toContain(
      GRIMOIRE_INVITATION_EMAIL_COPY.intro({
        invitedBy: "Rowan Owner",
        owner: undefined,
        grimoireName: first.name,
      }),
    );
    expect(fromOwner.text).toContain(
      GRIMOIRE_INVITATION_EMAIL_COPY.notExpectedMember,
    );
    expect(fromOwner.text).not.toContain(
      GRIMOIRE_INVITATION_EMAIL_COPY.notExpected,
    );
  });
});

describe("use_case_join_grimoire_by_link", () => {
  test("an invited account names itself, completes sign-up and joins only that quest", async () => {
    const { owner, first, second } = await ownerWithTwoGrimoires();
    const email = testAddress();
    await invite(owner, first.id, email);
    const token = await emailedInvitationToken(owner, second.id, email);
    const invited = await accountOf(email);

    await expect(readInvitationLink(token, new Date())).resolves.toMatchObject({
      questId: second.id,
      needsName: true,
    });
    await expect(
      continueSignInAction(continueForm(token)),
    ).resolves.toMatchObject({
      kind: "invalid",
    });
    expect((await accountOf(email)).accountState).toBe("invited");
    await expect(currentUser()).resolves.toBeUndefined();

    await expectRedirect(
      () => continueSignInAction(continueForm(token, " Morgan ")),
      `/grimoires/${second.id}`,
    );

    await expect(currentUser()).resolves.toMatchObject({
      id: invited.id,
      name: "Morgan",
      accountState: "signed_up",
    });
    await expect(getGrimoire(invited.id, second.id)).resolves.toBeDefined();
    await expect(getGrimoire(invited.id, first.id)).resolves.toBeUndefined();
    await expect(listPendingGrimoires(invited.id)).resolves.toMatchObject([
      { questId: first.id },
    ]);
  });

  test("an existing user joins without a name and keeps theirs", async () => {
    const [{ owner, first, second }, existing] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    const token = await emailedInvitationToken(owner, first.id, existing.email);
    await invite(owner, second.id, existing.email);

    await expectRedirect(
      () => continueSignInAction(continueForm(token)),
      `/grimoires/${first.id}`,
    );

    await expect(currentUser()).resolves.toStrictEqual(existing);
    await expect(listPendingGrimoires(existing.id)).resolves.toMatchObject([
      { questId: second.id },
    ]);
  });

  test("a link signed in as someone else signs in as the invitee", async () => {
    const [{ owner, first }, other] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    const email = testAddress();
    const token = await emailedInvitationToken(owner, first.id, email);
    await signIn(other);

    await expectRedirect(
      () => continueSignInAction(continueForm(token, "Ash")),
      `/grimoires/${first.id}`,
    );

    expect((await currentUser())?.email).toBe(email);
    await expect(getGrimoire(other.id, first.id)).resolves.toBeUndefined();
  });

  test("a used, replaced or withdrawn link no longer works", async () => {
    const [{ owner, first, second }, user] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    const used = await emailedInvitationToken(owner, first.id, user.email);
    await expectRedirect(
      () => continueSignInAction(continueForm(used)),
      `/grimoires/${first.id}`,
    );
    const replaced = await emailedInvitationToken(owner, second.id, user.email);
    const fresh = await emailedInvitationToken(owner, second.id, user.email);
    await removeFromGrimoire(owner.id, { questId: second.id, person: user.id });

    const tokens = [used, replaced, fresh];

    await expect(
      Promise.all(tokens.map((token) => readInvitationLink(token, new Date()))),
    ).resolves.toStrictEqual([undefined, undefined, undefined]);

    await Promise.all(
      tokens.map((token) =>
        expectRedirect(
          () => continueSignInAction(continueForm(token)),
          "/login/link",
          { token },
        ),
      ),
    );

    await expect(getGrimoire(user.id, second.id)).resolves.toBeUndefined();
  });

  test("a link reopened after joining says it no longer works, points to Quests only if pending, and names nothing", async () => {
    const [{ owner, first }, user] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    const token = await emailedInvitationToken(owner, first.id, user.email);
    await expectRedirect(
      () => continueSignInAction(continueForm(token)),
      `/grimoires/${first.id}`,
    );

    const signedIn = await linkPageHtml(token);

    expect(signedIn).toContain(LINK_PAGE_COPY.expired);
    expect(signedIn).toContain(
      renderToStaticMarkup(LINK_PAGE_COPY.expiredNext),
    );
    expect(signedIn).toContain(
      `href="/library">${LINK_PAGE_COPY.openGrimoires}</a>`,
    );
    expect(signedIn).not.toContain(first.name);
    expect(signedIn).not.toContain('href="/login"');

    signOut();
    const signedOut = await linkPageHtml(token);

    expect(signedOut).toContain(LINK_PAGE_COPY.expired);
    expect(signedOut).toContain(`href="/login">${LINK_PAGE_COPY.logIn}</a>`);
    expect(signedOut).not.toContain(LINK_PAGE_COPY.openGrimoires);
    expect(signedOut).not.toContain(first.name);
  });

  test("an invited account completes sign-up from an ordinary sign-in link too", async () => {
    const { owner, first } = await ownerWithTwoGrimoires();
    const email = testAddress();
    await invite(owner, first.id, email);
    const invited = await accountOf(email);
    const token = await emailedLoginToken(invited);

    await expect(
      continueSignInAction(continueForm(token)),
    ).resolves.toMatchObject({
      kind: "invalid",
    });

    await expectRedirect(
      () => continueSignInAction(continueForm(token, "Rae")),
      HOME_PATH,
    );

    await expect(currentUser()).resolves.toMatchObject({
      name: "Rae",
      accountState: "signed_up",
    });
    await expect(listPendingGrimoires(invited.id)).resolves.toMatchObject([
      { questId: first.id },
    ]);
  });
});

describe("use_case_accept_pending_grimoire", () => {
  test("accepting one pending quest leaves the others pending", async () => {
    const [{ owner, first, second }, user] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    await addInvitee(owner, first.id, user);
    await addInvitee(owner, second.id, user);
    await signIn(user);

    await expect(
      answerInvitationAction({ questId: first.id, accept: true }),
    ).resolves.toStrictEqual({ kind: "done" });
    expect((await listGrimoires(user.id)).map(({ id }) => id)).toStrictEqual([
      first.id,
    ]);
    await expect(listPendingGrimoires(user.id)).resolves.toMatchObject([
      { questId: second.id },
    ]);
    await expect(
      answerInvitationAction({ questId: first.id, accept: true }),
    ).resolves.toStrictEqual({ kind: "failed" });
  });

  test("declining removes the invitation without opening the quest", async () => {
    const [{ owner, first }, user] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    await addInvitee(owner, first.id, user);
    await signIn(user);

    await expect(
      answerInvitationAction({ questId: first.id, accept: false }),
    ).resolves.toStrictEqual({ kind: "done" });
    await expect(listPendingGrimoires(user.id)).resolves.toStrictEqual([]);
    await expect(getGrimoire(user.id, first.id)).resolves.toBeUndefined();
  });

  test("answering an invitation withdrawn meanwhile fails and refreshes the invitations", async () => {
    expect.hasAssertions();

    const [{ owner, first }, user] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    await addInvitee(owner, first.id, user);

    await expect(
      removeFromGrimoire(owner.id, { questId: first.id, person: user.id }),
    ).resolves.toBe(true);

    await signIn(user);

    await expect(
      writeExpiresRead(
        () => listPendingGrimoires(user.id),
        async () => {
          await expect(
            answerInvitationAction({ questId: first.id, accept: true }),
          ).resolves.toStrictEqual({ kind: "failed" });
        },
      ),
    ).resolves.toBe(true);
    await expect(listPendingGrimoires(user.id)).resolves.toStrictEqual([]);
    await expect(getGrimoire(user.id, first.id)).resolves.toBeUndefined();
  });

  test("an invitation shows only the quest's name and inviter, and opens nothing", async () => {
    const [{ owner, first }, user] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    await addInvitee(owner, first.id, user);

    await expect(listPendingGrimoires(user.id)).resolves.toStrictEqual([
      {
        questId: first.id,
        name: first.name,
        status: "active",
        invitedBy: owner.email,
        invitedAt: matching.any(Date),
      },
    ]);
    await expect(
      listGrimoirePeople(user.id, first.id),
    ).resolves.toBeUndefined();
    await expect(listGrimoires(user.id)).resolves.toStrictEqual([]);
  });
});

describe("use_case_remove_grimoire_member", () => {
  test("a removed member's quest page can't be found", async () => {
    const [{ owner, first }, member] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    await addMember(owner, first.id, member);
    await removeFromGrimoire(owner.id, {
      questId: first.id,
      person: member.id,
    });
    await signIn(member);

    await expect(getGrimoire(member.id, first.id)).resolves.toBeUndefined();

    await expect(grimoireShowsNotFound(first.id)).resolves.toBe(true);
  });
});

describe("how a quest is shared, wherever quests are listed", () => {
  test("the owner's quest with members is shared, a member sees its owner, and private quests stay unmarked", async () => {
    const [{ owner, first, second }, member] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    await saveUserName(owner.id, "Rowan Owner");
    await addMember(owner, first.id, member);
    const own = await testData(member).quest();

    const [list] = await readPassages(member.id, first.id);
    requireTestCondition(
      list !== undefined,
      "The member cannot see the quest's starting lists",
    );

    await expect(
      writePassageContents(member.id, first.id, list.id, {
        kind: "add",
        text: "Sketch the shared quest",
      }),
    ).resolves.toMatchObject({ result: "saved" });

    const [ownerGrimoires, memberGrimoires, [newest]] = await Promise.all([
      listGrimoires(owner.id),
      listGrimoires(member.id),
      readGrimoireEntries(member.id),
    ]);

    expect(sharingOf(ownerGrimoires, first.id)).toStrictEqual({
      kind: "shared",
    });
    expect(sharingOf(ownerGrimoires, second.id)).toStrictEqual({
      kind: "private",
    });
    expect(sharingOf(memberGrimoires, first.id)).toStrictEqual({
      kind: "joined",
      owner: "Rowan Owner",
    });
    expect(sharingOf(memberGrimoires, own.id)).toStrictEqual({
      kind: "private",
    });
    expect(newest?.quest).toMatchObject({
      id: first.id,
      sharing: { kind: "joined", owner: "Rowan Owner" },
    });
  });
});

describe("removal and sign-out leave no stuck state", () => {
  test("signing out everywhere stops invitation links but leaves invitations pending", async () => {
    const [{ owner, first }, user] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
    ]);
    const token = await emailedInvitationToken(owner, first.id, user.email);

    await endEverySession(user.id);

    await expect(
      readInvitationLink(token, new Date()),
    ).resolves.toBeUndefined();
    await expect(listPendingGrimoires(user.id)).resolves.toMatchObject([
      { questId: first.id },
    ]);
  });
});

describe("quest members", () => {
  test("use_case_grimoire_member_powers", async () => {
    const [{ owner, first }, member, other] = await Promise.all([
      ownerWithTwoGrimoires(),
      testUser(),
      testUser(),
    ]);
    await addMember(owner, first.id, member);
    await addMember(owner, first.id, other);
    const name = "Shared work";
    const email = testAddress();
    await signIn(member);

    await expect(
      renameGrimoireAction(
        { kind: "idle" },
        formOf({ questId: first.id, name }),
      ),
    ).resolves.toMatchObject({ kind: "saved", name });
    await expect(
      changeGrimoireStatusAction({ questId: first.id, status: "deleted" }),
    ).resolves.toBeUndefined();
    await expect(getGrimoire(owner.id, first.id)).resolves.toMatchObject({
      name,
      status: "deleted",
    });
    await expect(
      inviteToGrimoireAction({ questId: first.id, email }),
    ).resolves.toMatchObject({ kind: "saved" });

    const invitee = await accountOf(email);

    await expect(listPendingGrimoires(invitee.id)).resolves.toMatchObject([
      { questId: first.id },
    ]);
    await expect(
      removeFromGrimoireAction({ questId: first.id, person: owner.id }),
    ).resolves.toMatchObject({ kind: "problem" });
    await expect(getGrimoire(owner.id, first.id)).resolves.toBeDefined();
    await expect(
      removeFromGrimoireAction({ questId: first.id, person: other.id }),
    ).resolves.toMatchObject({ kind: "saved" });
    await expect(getGrimoire(other.id, first.id)).resolves.toBeUndefined();
  });
});
