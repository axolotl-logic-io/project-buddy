// For the server tests of use_case_private_data: two users side by side in
// the test database, each with their own data, and the account changes
// those tests make. The setup file (vitest.server-setup.ts) deletes
// both users, and what they own, after the test.

import { eq } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import {
  type TestData,
  testData,
} from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { signIn } from "./session-test-kit.ts";

// Two new users and their data. She is signed in; the other user isn't.
interface TwoUsers {
  readonly her: User;
  readonly herData: TestData;
  readonly other: User;
  readonly otherData: TestData;
}

// Two new users of the test's own, with her signed in.
async function twoUsers(): Promise<TwoUsers> {
  const her = await testUser();
  const other = await testUser();
  await signIn(her);
  return { her, herData: testData(her), other, otherData: testData(other) };
}

// Deletes the user's account and everything of theirs: quests and what
// they hold go with the row. The stores have no delete, so this
// names the table, as the user kit does.
async function deleteAccount(user: User): Promise<void> {
  await getDb().delete(users).where(eq(users.id, user.id));
}

export { deleteAccount, twoUsers };
