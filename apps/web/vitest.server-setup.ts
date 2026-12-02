// Runs before every server test file (vitest.server.config.mts). It refuses
// to run any test without the server suite's settings
// (scripts/test-env/suite-environment.ts); serves the test's session cookies
// as next/headers' `cookies()`; records next/cache's tags and lifetimes
// instead of keeping anything; runs next/server's `after()` tasks at once; and after each
// test waits for those tasks, signs out and deletes the test's users and
// data (the kits in test/component-integration/test-database/ and
// test/support/test-database/).
import { afterAll, afterEach, beforeEach, inject, vi } from "vitest";
import { checkSuiteEnvironment } from "./scripts/test-env/suite-environment.ts";
import { closeDb } from "./src/db/client.ts";
import {
  beginAfterTasks,
  endAfterTasks,
} from "./test/component-integration/test-database/after-test-kit.ts";
import {
  beginReadCacheTest,
  endReadCacheTest,
} from "./test/component-integration/test-database/read-cache-test-kit.ts";
import {
  beginTestSession,
  endTestSession,
} from "./test/component-integration/test-database/session-test-kit.ts";
import { deleteTestUsers } from "./test/support/test-database/user-test-kit.ts";

checkSuiteEnvironment();

// The site's Zotero client talks to the run's fake Zotero
// (test/support/zotero/fake-zotero.ts), as the client the suite's settings
// name (scripts/test-env/suite-environment.ts).
const zoteroOrigin = inject("zoteroOrigin");
vi.stubEnv("ZOTERO_API_ORIGIN", zoteroOrigin);
vi.stubEnv("ZOTERO_OAUTH_ORIGIN", zoteroOrigin);

// The factories are hoisted above the imports, so they import the kit
// themselves.
vi.mock("next/headers", async (importOriginal) => {
  const { sessionCookies } = await import(
    "./test/component-integration/test-database/session-test-kit.ts"
  );
  return {
    ...(await importOriginal<typeof import("next/headers")>()),
    cookies: sessionCookies,
  };
});

// `connection()` waits for a request, and Next's `after()` needs one, which
// a server test has none of.
vi.mock("next/server", async (importOriginal) => {
  const { after } = await import(
    "./test/component-integration/test-database/after-test-kit.ts"
  );
  return {
    ...(await importOriginal<typeof import("next/server")>()),
    connection: (): Promise<void> => Promise.resolve(),
    after,
  };
});

// Next's tags and lifetimes need its cache scopes and a request.
vi.mock("next/cache", async (importOriginal) => {
  const { cacheLife, cacheTag, revalidateTag } = await import(
    "./test/component-integration/test-database/read-cache-test-kit.ts"
  );
  return {
    ...(await importOriginal<typeof import("next/cache")>()),
    cacheLife,
    cacheTag,
    revalidateTag,
  };
});

// The stores expire kept reads only on the Next server, which sets
// NEXT_RUNTIME; the server tests stand in for its Node runtime.
vi.stubEnv("NEXT_RUNTIME", "nodejs");

beforeEach(() => {
  beginTestSession();
  beginReadCacheTest();
  beginAfterTasks();
});

afterEach(async () => {
  await endAfterTasks();
  endReadCacheTest();
  endTestSession();
  await deleteTestUsers();
});

afterAll(closeDb);
