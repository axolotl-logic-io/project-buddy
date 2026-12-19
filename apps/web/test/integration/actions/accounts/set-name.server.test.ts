import { describe, expect, test } from "vitest";
import { setNameAction } from "@/actions/accounts/profile.ts";
import { findUserByEmail } from "@/server/writes/accounts/users-store.ts";
import { ACCOUNT_COPY } from "@/shared/presentation/copy/account.ts";
import { testUser } from "../../../support/test-database/user-test-kit.ts";

import { signIn } from "../../test-database/session-test-kit.ts";

describe("set name", () => {
  test("use_case_set_name", async () => {
    const user = await testUser();
    const other = await testUser();
    await signIn(user);
    const form = new FormData();
    form.set("name", "  Mabel ");
    form.set("userId", other.id);

    await expect(setNameAction({ kind: "idle" }, form)).resolves.toStrictEqual({
      kind: "saved",
    });
    await expect(findUserByEmail(user.email)).resolves.toMatchObject({
      name: "Mabel",
    });
    await expect(findUserByEmail(other.email)).resolves.toMatchObject({
      name: other.name,
    });

    form.set("name", "{x}");

    await expect(setNameAction({ kind: "idle" }, form)).resolves.toStrictEqual({
      kind: "invalid",
      message: ACCOUNT_COPY.nameBraces,
    });
    await expect(findUserByEmail(user.email)).resolves.toMatchObject({
      name: "Mabel",
    });

    form.set("name", "");

    await expect(setNameAction({ kind: "idle" }, form)).resolves.toStrictEqual({
      kind: "invalid",
      message: ACCOUNT_COPY.nameRequired,
    });
    await expect(findUserByEmail(user.email)).resolves.toMatchObject({
      name: "Mabel",
    });
  });
});
