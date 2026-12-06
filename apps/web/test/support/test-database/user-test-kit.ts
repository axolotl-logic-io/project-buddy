// Users of a server test or an e2e test, in the test database. Each is new,
// under an address no other test uses, so tests running beside it never see
// its data. The server tests' setup file (vitest.server-setup.ts) and the
// e2e fixtures (test/system/fixtures.ts) delete them, with everything they own and
// their rate-limit rows, after each test.
//
// A fixture account has Rites on, so the Grimoire and performances are open
// to it, unless the test asks for one without. An account the site makes,
// such as at sign-up, has Rites off, as in production.

import { inArray } from "drizzle-orm";
import { endRateLimitWindowsFor } from "@/accounts/rate-limits.ts";
import {
  findUserByEmail,
  normalizeEmail,
  type User,
} from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";

// The users this test has made and not yet deleted.
const madeUsers: User[] = [];
// Addresses this test handed out for the site to make accounts for, such as
// by a quest invitation.
const madeAddresses: string[] = [];

// Fixtures may create accounts directly; runtime account creation requires
// confirming an emailed verification link and has no public create-by-address export.
async function createTestAccount(
  email: string,
  { ritesEnabled = true }: { readonly ritesEnabled?: boolean } = {},
): Promise<User> {
  await getDb()
    .insert(users)
    .values({ email: normalizeEmail(email), ritesEnabled })
    .onConflictDoNothing();
  const user = await findUserByEmail(email);
  if (user === undefined) {
    throw new Error("The fixture account was not saved");
  }
  return user;
}

// A new user of the test's own, with Rites on unless options say.
async function testUser(
  options: { readonly ritesEnabled?: boolean } = {},
): Promise<User> {
  const user = await createTestAccount(
    `server-${crypto.randomUUID()}@example.test`,
    options,
  );
  madeUsers.push(user);
  return user;
}

// A new address of the test's own, for the site itself to make an account
// for, such as an invitation's invited account. Its account, if any, is
// deleted after the test like testUser's.
function testAddress(): string {
  const address = `invited-${crypto.randomUUID()}@example.test`;
  madeAddresses.push(address);
  return address;
}

// Deletes every user the test made, with everything they own and their
// address's rate-limit rows. The stores have no delete, so this names the
// tables. One statement deletes them all: deleting a team quest's owner
// and its member apart, at once, would deadlock on the membership row that
// both cascade to. Their quests go first, so a write the site is still
// running when the test ends, which locks its quest and then adds rows that
// name its user, finishes before the delete locks the user, rather than
// deadlocking with it.
async function deleteTestUsers(): Promise<void> {
  const invited = await Promise.all(
    madeAddresses.splice(0).map((address) => findUserByEmail(address)),
  );
  for (const user of invited) {
    if (user !== undefined) {
      madeUsers.push(user);
    }
  }
  const made = madeUsers.splice(0);
  if (made.length === 0) {
    return;
  }
  const ids = made.map(({ id }) => id);
  await getDb().delete(quests).where(inArray(quests.userId, ids));
  await getDb().delete(users).where(inArray(users.id, ids));
  await Promise.all(
    made.map(({ email }) => endRateLimitWindowsFor({ address: email })),
  );
}

export { createTestAccount, deleteTestUsers, testAddress, testUser };
