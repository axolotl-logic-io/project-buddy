// Shared fixtures for system and acceptance tests. Suites can extend test
// with their own fixtures, and import expect from Playwright. Name each
// test or its group with the slug in use-cases/. A spec file groups the
// cases that exercise one part
// of the site and share its helpers, whichever area's file they
// are in: when-things-go-wrong.spec.ts, for example, holds Access's
// lapsed-session case. `logIn` in log-in.ts signs a page in as
// the test's account.
//
// The accounts and their data come from the server tests' kit in
// src/test-database/, so both kinds of test make them one way.
//
// - Each test has its own account, so it sees only the quests it makes,
//   whatever runs beside it. `otherAccount` is a second one. Both are
//   deleted, with everything in them and their rate-limit rows, when the
//   test ends (testUser and deleteTestUsers in user-test-kit.ts). A worker
//   runs one test at a time, so the kit's users are this test's alone.
// - Each test's browser sends its own client address, `clientAddress`, so
//   rate limits on one test never hold up another. `otherClientAddress` is a
//   second one, for a test that switches its browser to another connection.
// - The rate-limit rows of `newAddress` and of each client address are
//   deleted when the test ends, through endRateLimitWindowsFor.
// - `newAddress` is an email address no account has, for a test that signs
//   up through the site. The account the site makes for it is deleted when
//   the test ends.
// - `testData` makes the account's quests through the app's
//   stores, and adds manual sections through the manual index, in the test
//   database (testData in data-test-kit.ts). The sections are removed when
//   the test ends.
// - Every test fails if a page of its browser logs an error to the console
//   or throws one it doesn't catch (pageProblems).
// - `newDevice` opens another browser, such as her phone, which shares
//   nothing with the test's. Each sends a client address of its own, whose
//   rate-limit rows are deleted when the test ends, and fails the test if a
//   page of it logs or throws an error. Every one is closed when the test
//   ends, whether it passed or not. Specs open browsers only through it
//   (lint/system-test-devices.grit).

import {
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  test as base,
  expect,
  type LaunchOptions,
  type WorkerInfo,
} from "@playwright/test";
import { eq } from "drizzle-orm";
import { endRateLimitWindowsFor } from "@/accounts/rate-limits.ts";
import { normalizeEmail, type User } from "@/accounts/users-store.ts";
import { type Database, getDb } from "@/db/client.ts";
import { signUpLinks } from "@/db/tables/sign-up-links.ts";
import { users } from "@/db/tables/users.ts";
import { HTTP_STATUS } from "@/http-status.ts";
import { chromiumCertificateArgument } from "../../../scripts/test-env/chromium-certificate.ts";
import { playwrightRunId } from "../../../scripts/test-env/suite-environment.ts";
import { testRequestHeaders } from "../../../scripts/test-env/test-http.mts";
import { watchPageProblems } from "../page-problems.ts";
import {
  type TestData as AccountData,
  testData,
} from "../test-database/data-test-kit.ts";
import { deleteTestUsers, testUser } from "../test-database/user-test-kit.ts";

// Quests of one account that a test needs before it starts, and
// the account they are made for.
interface TestData extends AccountData {
  readonly account: User;
}

// The settings of another browser. Its x-forwarded-for header is its own
// client address, so it takes no other headers.
type DeviceOptions = Omit<BrowserContextOptions, "extraHTTPHeaders">;

// Opens another browser.
type NewDevice = (options?: DeviceOptions) => Promise<BrowserContext>;

interface Fixtures {
  // The test's account, which logIn signs in as.
  readonly account: User;
  // The account's quests.
  readonly testData: TestData;
  // A second account, for tests of more than one account.
  readonly otherAccount: User;
  // The client address the test's browser sends, in x-forwarded-for.
  readonly clientAddress: string;
  // Another client address of the test's own, which the browser sends only
  // once the test sets it.
  readonly otherClientAddress: string;
  // An email address no account has yet, for signing up through the site.
  readonly newAddress: string;
  // Opens another browser, with its own client address.
  readonly newDevice: NewDevice;
}

interface AutoFixtures {
  // The errors the test's pages logged or threw, which must be none.
  readonly pageProblems: readonly string[];
}

interface WorkerFixtures {
  // The run's test database, which DATABASE_URL names.
  readonly database: Database;
  readonly nextClientAddress: () => string;
}

const HEXADECIMAL = 16;

// Each worker allocates addresses from IPv6's documentation range.
async function useClientAddresses(
  { database: _database }: { database: Database },
  use: (nextClientAddress: () => string) => Promise<void>,
  { workerIndex }: WorkerInfo,
): Promise<void> {
  const worker = workerIndex.toString(HEXADECIMAL);
  let addresses = 0;
  await use(() => {
    addresses += 1;
    return `2001:db8:${worker}::${addresses.toString(HEXADECIMAL)}`;
  });
}

// A new account, under an address no other test uses, deleted with its
// quests and rate-limit rows when the test ends, together
// with any other account the test made. It needs no other fixture, but
// Playwright reads a fixture's first argument as a destructured object.
async function useAccount(
  { database: _database }: { database: Database },
  use: (account: User) => Promise<void>,
): Promise<void> {
  await use(await testUser());
  await deleteTestUsers();
}

// Test data of the account, with manual sections that are removed when the
// test ends.
async function useTestData(
  { account }: { account: User },
  use: (testData: TestData) => Promise<void>,
): Promise<void> {
  await use({ account, ...testData(account) });
}

// The test server's run header travels with every request, including from
// another client address or a browser the test opens itself.
function testClientHeaders(clientAddress: string): Record<string, string> {
  return {
    ...testRequestHeaders(playwrightRunId()),
    "x-forwarded-for": clientAddress,
  };
}

// Gives the test's browser its own client address.
async function useUniqueClientAddress(
  {
    context,
    clientAddress,
  }: { context: BrowserContext; clientAddress: string },
  use: (context: BrowserContext) => Promise<void>,
): Promise<void> {
  await context.setExtraHTTPHeaders(testClientHeaders(clientAddress));
  await use(context);
}

// A client address of the test's own, whose rate-limit rows are deleted when
// the test ends.
async function useClientAddress(
  { nextClientAddress }: Pick<WorkerFixtures, "nextClientAddress">,
  use: (clientAddress: string) => Promise<void>,
): Promise<void> {
  const clientAddress = nextClientAddress();
  await use(clientAddress);
  await endRateLimitWindowsFor({ clientKey: clientAddress });
}

// An address no account has, whose account, if the site makes one, and
// rate-limit rows are deleted when the test ends.
async function useNewAddress(
  { database }: { database: Database },
  use: (address: string) => Promise<void>,
): Promise<void> {
  const address = normalizeEmail(`e2e-new-${crypto.randomUUID()}@example.test`);
  await use(address);
  await database.delete(signUpLinks).where(eq(signUpLinks.email, address));
  await database.delete(users).where(eq(users.email, address));
  await endRateLimitWindowsFor({ address });
}

// Opens browsers that share nothing with the test's, each with a client
// address of its own. When the test ends, whether it passed or not, closes
// them, deletes their addresses' rate-limit rows, and fails the test if a
// page of one logged or threw an error.
async function useNewDevice(
  {
    browser,
    nextClientAddress,
  }: { browser: Browser; nextClientAddress: () => string },
  use: (newDevice: NewDevice) => Promise<void>,
): Promise<void> {
  const devices: BrowserContext[] = [];
  const clientAddresses: string[] = [];
  const problems: (readonly string[])[] = [];
  await use(async (options) => {
    const clientAddress = nextClientAddress();
    clientAddresses.push(clientAddress);
    const device = await browser.newContext(options);
    devices.push(device);
    problems.push(await watchPageProblems(device));
    await device.setExtraHTTPHeaders(testClientHeaders(clientAddress));
    return device;
  });
  await Promise.all(devices.map((device) => device.close()));
  await Promise.all(
    clientAddresses.map((clientKey) => endRateLimitWindowsFor({ clientKey })),
  );
  expect(
    problems.flat(),
    "errors the other browsers' pages logged or threw",
  ).toStrictEqual([]);
}

// Records the errors of every page of the test's browser, and fails the
// test if there were any.
async function usePageProblems(
  { context }: { context: BrowserContext },
  use: (problems: readonly string[]) => Promise<void>,
): Promise<void> {
  // Chromium logs a resource error even when the app handles a refused
  // write. Match each diagnostic to an actual response from the test gate.
  const refused = new Map<string, number>();
  const unavailable: { readonly url: string; readonly problem: string }[] = [];
  context.on("response", (response) => {
    const { "x-project-buddy-release": release } = response.headers();
    if (
      response.status() === HTTP_STATUS.serviceUnavailable &&
      release === "dpl_system closed:dpl_system"
    ) {
      const url = response.url();
      refused.set(url, (refused.get(url) ?? 0) + 1);
    }
  });
  const problems = await watchPageProblems(context, (url, problem) => {
    unavailable.push({ url, problem });
  });
  await use(problems);
  const unexpected = unavailable.flatMap(({ url, problem }) => {
    const count = refused.get(url) ?? 0;
    if (count === 0) {
      return [problem];
    }
    refused.set(url, count - 1);
    return [];
  });
  expect(
    [...problems, ...unexpected],
    "errors the pages logged or threw",
  ).toStrictEqual([]);
}

// The server publishes its certificate before Playwright starts its workers.
async function useBrowserLaunchOptions(
  {
    browserName,
    launchOptions,
  }: { browserName: string; launchOptions: LaunchOptions },
  use: (options: LaunchOptions) => Promise<void>,
): Promise<void> {
  if (browserName === "chromium") {
    await use({
      ...launchOptions,
      args: [
        ...(launchOptions.args ?? []),
        await chromiumCertificateArgument(),
      ],
    });
    return;
  }
  await use(launchOptions);
}

const test = base.extend<Fixtures & AutoFixtures, WorkerFixtures>({
  launchOptions: [useBrowserLaunchOptions, { scope: "worker" }],
  pageProblems: [usePageProblems, { auto: true }],
  database: [getDb(), { scope: "worker" }],
  nextClientAddress: [useClientAddresses, { scope: "worker" }],
  clientAddress: useClientAddress,
  otherClientAddress: useClientAddress,
  newAddress: useNewAddress,
  newDevice: useNewDevice,
  context: useUniqueClientAddress,
  account: useAccount,
  testData: useTestData,
  otherAccount: useAccount,
});

export type { NewDevice };
export { test, testClientHeaders };
