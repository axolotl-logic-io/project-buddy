// Users of a server test or an e2e test, in the test database. Each is new,
// under an address no other test uses, so tests running beside it never see
// its data. The server tests' setup file (vitest.server-setup.ts) and the
// e2e fixtures (test/system/fixtures.ts) delete them, with everything they own and
// their rate-limit rows, after each test.
//
import { inArray } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { endRateLimitWindowsFor } from "@/server/writes/accounts/rate-limits.ts";
import { findUserByEmail } from "@/server/writes/accounts/users-store.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import { normalizeEmail } from "@/shared/domain/accounts/email.ts";

// The users this test has made and not yet deleted.
const madeUsers: User[] = [];
// Addresses this test handed out for the site to make accounts for, such as
// by a quest invitation.
const madeAddresses: string[] = [];

// Fixtures may create accounts directly; runtime account creation requires
// confirming an emailed verification link and has no public create-by-address export.
async function createTestAccount(email: string): Promise<User> {
  await getDb()
    .insert(users)
    .values({ email: normalizeEmail(email) })
    .onConflictDoNothing();
  const user = await findUserByEmail(email);
  if (user === undefined) {
    throw new Error("The fixture account was not saved");
  }
  return user;
}

// A new user of the test's own.
async function testUser(): Promise<User> {
  const user = await createTestAccount(
    `server-${crypto.randomUUID()}@example.test`,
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
