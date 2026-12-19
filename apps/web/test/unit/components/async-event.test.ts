import { afterEach, describe, expect, test, vi } from "vitest";
import { reportAsyncEventFailure } from "@/client/shared/async-event.ts";

describe("async event", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("an unexpected async event failure reaches the global error handler", async () => {
    const failure = new Error("The action failed");
    const reported = Promise.withResolvers<unknown>();
    vi.stubGlobal("reportError", reported.resolve);

    reportAsyncEventFailure(Promise.reject(failure));

    await expect(reported.promise).resolves.toBe(failure);
  });
});
