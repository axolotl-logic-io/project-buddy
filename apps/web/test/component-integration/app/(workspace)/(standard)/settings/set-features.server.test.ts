// "use_case_turn_on_rites" in use-cases/accounts.md, against the test
// database: an account starts with Rites off, and Settings turns it on or
// off for the signed-in user alone.

import { describe, expect, test } from "vitest";
import {
  findOrInviteAccount,
  findUserByEmail,
} from "@/accounts/users-store.ts";
import { setFeaturesAction } from "@/app/(workspace)/(standard)/settings/actions.ts";
import { getDb } from "@/db/client.ts";
import {
  testAddress,
  testUser,
} from "../../../../../support/test-database/user-test-kit.ts";
import { formOf } from "../../../../test-database/form-test-kit.ts";
import { signIn } from "../../../../test-database/session-test-kit.ts";

describe("use_case_turn_on_rites", () => {
  test("an account the site makes starts with Rites off", async () => {
    const address = testAddress();
    await findOrInviteAccount(getDb(), address);

    expect((await findUserByEmail(address))?.ritesEnabled).toBe(false);
  });

  test("turns Rites on for the signed-in user, and no one else", async () => {
    const [user, other] = [
      await testUser({ ritesEnabled: false }),
      await testUser({ ritesEnabled: false }),
    ];
    await signIn(user);

    await expect(
      setFeaturesAction(
        { kind: "idle" },
        formOf({ rites: "on", userId: other.id }),
      ),
    ).resolves.toStrictEqual({ kind: "saved", ritesEnabled: true });
    expect((await findUserByEmail(user.email))?.ritesEnabled).toBe(true);
    expect((await findUserByEmail(other.email))?.ritesEnabled).toBe(false);
  });

  test("turns Rites off when its box is left unchecked", async () => {
    const user = await testUser({ ritesEnabled: true });
    await signIn(user);

    await expect(
      setFeaturesAction({ kind: "idle" }, formOf({})),
    ).resolves.toStrictEqual({ kind: "saved", ritesEnabled: false });
    expect((await findUserByEmail(user.email))?.ritesEnabled).toBe(false);
  });
});
