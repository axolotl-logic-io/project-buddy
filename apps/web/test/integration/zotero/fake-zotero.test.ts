import { describe, expect, test } from "vitest";
import { HTTP_STATUS } from "@/shared/domain/http-status.ts";
import { REPOSITORY_TEST_BUDGET } from "../../support/test-timeouts.mts";
import { startFakeZotero } from "../../support/zotero/fake-zotero.ts";

describe("Zotero service fake", () => {
  test("the Zotero fake rejects requests outside its run's URL prefix", async () => {
    const { origin, server } = await startFakeZotero();
    try {
      const path = "/_fake/users";
      const createUser = {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "port probe" }),
      };
      const unprefixed = await fetch(new URL(path, origin), {
        ...createUser,
        signal: AbortSignal.timeout(REPOSITORY_TEST_BUDGET.timeout),
      });

      expect(unprefixed.status).toBe(HTTP_STATUS.notFound);

      const prefixed = await fetch(`${origin}${path}`, {
        ...createUser,
        signal: AbortSignal.timeout(REPOSITORY_TEST_BUDGET.timeout),
      });

      expect(prefixed.status).toBe(HTTP_STATUS.ok);
      await expect(prefixed.json()).resolves.toHaveProperty("userId");
    } finally {
      await server[Symbol.asyncDispose]();
    }
  });
});
