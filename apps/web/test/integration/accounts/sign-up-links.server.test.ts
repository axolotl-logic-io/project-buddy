import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";
import { continueSignInAction } from "@/actions/accounts/continue-sign-in.ts";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { signUpLinks } from "@/server/infrastructure/db/tables/sign-up-links.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { readSignInLinkUser } from "@/server/reads/accounts/sign-in-link-reads.ts";
import { readSignUpEmail } from "@/server/reads/accounts/sign-up-link-reads.ts";
import { endRateLimitWindowsFor } from "@/server/writes/accounts/rate-limits.ts";
import { requestSignInLink } from "@/server/writes/accounts/sign-in-links.ts";
import {
  confirmSignUp,
  sendSignUpLink,
} from "@/server/writes/accounts/sign-up-links.ts";
import {
  endEverySession,
  findUserByEmail,
} from "@/server/writes/accounts/users-store.ts";
import { LIFE_NAME, listGrimoires } from "@/server/writes/grimoires/store.ts";
import { USER_NAME_MAX_LENGTH } from "@/shared/domain/accounts/user-name.ts";
import { type Clock, systemNow } from "@/shared/domain/clock.ts";
import type { UserId } from "@/shared/domain/ids.ts";
import { LINK_PAGE_COPY } from "@/shared/presentation/copy/login.ts";
import { emailsTo } from "../../support/email/outbox-files.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import {
  createTestAccount,
  testUser,
} from "../../support/test-database/user-test-kit.ts";
import { afterTasksDone } from "../test-database/after-test-kit.ts";
import {
  continueSignIn,
  emailedLoginToken,
  emailLinkToken,
  emailSentTo,
} from "../test-database/sign-in-link-test-kit.ts";

const TOKEN_LENGTH = 43;
const LIFETIME_MS = 1_800_000;
const MABEL = { name: "Mabel", timeZone: "UTC" };
const ORIGIN = "http://localhost:3494";
const addresses: string[] = [];

function newAddress(): string {
  const email = `signup-${crypto.randomUUID()}@example.test`;
  addresses.push(email);
  return email;
}

// The names of the user's Lives.
async function livesOf(user: UserId): Promise<string[]> {
  const quests = await listGrimoires(user);
  return quests.filter(({ life }) => life).map(({ name }) => name);
}

async function request(
  email: string,
  clock: Clock = systemNow,
): Promise<string> {
  const address = email.trim().toLowerCase();
  const message = await emailSentTo(address, () =>
    requestSignInLink(
      {
        email,
        requestHeaders: new Headers({
          origin: ORIGIN,
          "x-forwarded-for": address,
        }),
      },
      clock,
    ),
  );
  return emailLinkToken(message);
}

describe("sign up links", () => {
  afterEach(async () => {
    await afterTasksDone();
    const made = addresses.splice(0);
    if (made.length > 0) {
      await getDb().delete(signUpLinks).where(inArray(signUpLinks.email, made));
      await getDb().delete(users).where(inArray(users.email, made));
      await Promise.all(
        made.map((address) =>
          Promise.all([
            endRateLimitWindowsFor({ address }),
            endRateLimitWindowsFor({ clientKey: address }),
          ]),
        ),
      );
    }
  });

  test("public verification creates one ordinary account only after confirmation", async () => {
    const email = newAddress();
    const token = await request(` ${email.toUpperCase()} `);

    await expect(findUserByEmail(email)).resolves.toBeUndefined();
    await expect(readSignUpEmail(token, new Date())).resolves.toBe(email);
    await expect(
      readSignInLinkUser(token, new Date()),
    ).resolves.toBeUndefined();
    await expect(findUserByEmail(email)).resolves.toBeUndefined();

    await continueSignIn(token);
    const user = await findUserByEmail(email);

    expect(user?.role).toBe("user");
    expect(user?.name).toBe("Mabel");

    requireTestCondition(user !== undefined, "No verified account was created");

    await expect(
      confirmSignUp(token, new Date(), MABEL),
    ).resolves.toBeUndefined();
  });

  test("a new request replaces verification, and links expire at thirty minutes", async () => {
    const email = newAddress();
    const now = new Date("2026-03-10T12:00:00Z");
    const oldToken = await request(email, () => now);
    const token = await request(email, () => now);

    await expect(readSignUpEmail(oldToken, now)).resolves.toBeUndefined();
    await expect(confirmSignUp(oldToken, now, MABEL)).resolves.toBeUndefined();
    await expect(
      readSignUpEmail(token, new Date(now.getTime() + LIFETIME_MS - 1)),
    ).resolves.toBe(email);
    await expect(
      readSignUpEmail(token, new Date(now.getTime() + LIFETIME_MS)),
    ).resolves.toBeUndefined();
    await expect(
      confirmSignUp(token, new Date(now.getTime() + LIFETIME_MS), MABEL),
    ).resolves.toBeUndefined();
    await expect(findUserByEmail(email)).resolves.toBeUndefined();
  });

  test.each(["", "malformed", "a".repeat(TOKEN_LENGTH)])(
    "invalid or unknown verification %s creates nothing",
    async (token) => {
      await expect(readSignUpEmail(token, new Date())).resolves.toBeUndefined();
      await expect(
        confirmSignUp(token, new Date(), MABEL),
      ).resolves.toBeUndefined();
    },
  );

  test("concurrent confirmations consume verification once", async () => {
    const email = newAddress();
    const token = await request(email);
    const confirmed = await Promise.all([
      confirmSignUp(token, new Date(), MABEL),
      confirmSignUp(token, new Date(), MABEL),
    ]);

    expect(confirmed.filter((value) => value !== undefined)).toHaveLength(1);

    const rows = await getDb()
      .select()
      .from(users)
      .where(eq(users.email, email));

    expect(rows).toHaveLength(1);
  });

  test("a signup request for an existing account preserves its identity", async () => {
    const user = await testUser();
    const token = await request(user.email);

    expect((await readSignInLinkUser(token, new Date()))?.id).toBe(user.id);
    await expect(readSignUpEmail(token, new Date())).resolves.toBeUndefined();

    await continueSignIn(token);

    await expect(findUserByEmail(user.email)).resolves.toStrictEqual(user);

    await endRateLimitWindowsFor({ address: user.email });
    await endRateLimitWindowsFor({ clientKey: user.email });
  });

  test("verification returns the same account if it was created before confirmation, naming it if it had no name", async () => {
    const email = newAddress();
    const token = await request(email);
    const existing = await createTestAccount(email);

    expect((await confirmSignUp(token, new Date(), MABEL))?.id).toBe(
      existing.id,
    );
    await expect(findUserByEmail(email)).resolves.toStrictEqual({
      ...existing,
      name: "Mabel",
    });
  });

  test("signing out everywhere revokes pending verification for that account", async () => {
    const user = await testUser();
    const message = await emailSentTo(user.email, () =>
      sendSignUpLink(user.email, ORIGIN),
    );
    const token = emailLinkToken(message);
    await endEverySession(user.id);

    await expect(
      confirmSignUp(token, new Date(), MABEL),
    ).resolves.toBeUndefined();
  });

  test("sign-up requests share the public email request limits", async () => {
    const email = newAddress();
    await request(email);
    await request(email);
    await request(email);
    const sent = await emailsTo(email);
    await requestSignInLink({
      email,
      requestHeaders: new Headers({
        origin: ORIGIN,
        "x-forwarded-for": email.trim().toLowerCase(),
      }),
    });
    await afterTasksDone();

    await expect(emailsTo(email)).resolves.toStrictEqual(sent);
    await expect(findUserByEmail(email)).resolves.toBeUndefined();
  });

  test.each([
    "",
    "   ",
    "{name}",
    "two\nlines",
    "x".repeat(USER_NAME_MAX_LENGTH + 1),
  ])(
    "signup refuses invalid name %j without consuming verification",
    async (name) => {
      const email = newAddress();
      const token = await request(email);
      const form = new FormData();
      form.set("token", token);
      form.set("name", name);

      await expect(continueSignInAction(form)).resolves.toStrictEqual({
        kind: "invalid",
        message: LINK_PAGE_COPY.nameInvalid,
      });
      await expect(
        confirmSignUp(token, new Date(), { ...MABEL, name }),
      ).resolves.toBeUndefined();
      await expect(findUserByEmail(email)).resolves.toBeUndefined();
      await expect(readSignUpEmail(token, new Date())).resolves.toBe(email);
      await expect(
        confirmSignUp(token, new Date(), { ...MABEL, name: "  Mabel  " }),
      ).resolves.toBeDefined();
      expect((await findUserByEmail(email))?.name).toBe("Mabel");
    },
  );

  test("use_case_sign_up saves the time zone the new user chose", async () => {
    const email = newAddress();
    const token = await request(email);
    await confirmSignUp(token, new Date(), {
      ...MABEL,
      timeZone: "America/New_York",
    });

    expect((await findUserByEmail(email))?.timeZone).toBe("America/New_York");
  });

  test.each(["Mars/Olympus_Mons", ""])(
    "sign-up saves UTC for the unknown time zone %j",
    async (timeZone) => {
      const email = newAddress();
      const token = await request(email);
      await confirmSignUp(token, new Date(), { ...MABEL, timeZone });

      expect((await findUserByEmail(email))?.timeZone).toBe("UTC");
    },
  );

  test("use_case_life signing up or in makes one Life, before any page reads it", async () => {
    const email = newAddress();
    await continueSignIn(await request(email));
    const user = await findUserByEmail(email);
    requireTestCondition(user !== undefined, "No verified account was created");

    await expect(livesOf(user.id)).resolves.toStrictEqual([LIFE_NAME]);

    await continueSignIn(await emailedLoginToken(user));

    await expect(livesOf(user.id)).resolves.toStrictEqual([LIFE_NAME]);

    const earlier = await testUser();

    await expect(livesOf(earlier.id)).resolves.toStrictEqual([]);

    await continueSignIn(await emailedLoginToken(earlier));

    await expect(livesOf(earlier.id)).resolves.toStrictEqual([LIFE_NAME]);
  });
});
