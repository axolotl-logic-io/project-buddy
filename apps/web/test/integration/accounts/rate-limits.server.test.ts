// use_case_too_many_sign_in_requests's limits, counted by the test
// database: per address and client, per address across every client, and
// per client across every address, each with its own window. The e2e test
// walks the first limit through the sign-in page; this one walks them all.
// All email-limit tests that advance time register in this file. Both
// limiters clean the shared table, so separate worker clocks could delete
// another test's live reservations. Vitest runs these tests sequentially;
// each test still exercises concurrent submissions explicitly.

import { like } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { rateLimits } from "@/server/infrastructure/db/tables/rate-limits.ts";
import { readSessionSecret } from "@/server/infrastructure/env.ts";
import {
  countSignInLinkRequest,
  endRateLimitWindowsFor,
} from "@/server/writes/accounts/rate-limits.ts";

vi.mock(import("next/headers"), async () => {
  const { sessionCookies } = await import(
    "../test-database/session-test-kit.ts"
  );
  return {
    cookies: sessionCookies,
    headers: (): Promise<Headers> =>
      Promise.resolve(new Headers({ origin: "http://localhost:3494" })),
  };
});

// The limits in use-cases/accounts.md, and their windows.
const PER_ADDRESS_AND_CLIENT = 3;
const PER_CLIENT = 20;
const MS_PER_MINUTE = 60_000;
const ADDRESS_WINDOW_MINUTES = 15;
const CLIENT_WINDOW_MINUTES = 60;
// Clients that each fill their limit for one address: nine of the ten the
// address allows.
const FULL_CLIENTS = 3;

function newAddress(): string {
  return `rate-${crypto.randomUUID()}@example.test`;
}

function newClient(): string {
  return `client-${crypto.randomUUID()}`;
}

// The answers to count requests for the address from the client, one after
// another, at now.
async function askTimes(
  address: string,
  client: string,
  count: number,
  now: Date,
): Promise<boolean[]> {
  if (count === 0) {
    return [];
  }
  const answer = await countSignInLinkRequest(address, client, now);
  return [answer, ...(await askTimes(address, client, count - 1, now))];
}

// The answers to asking for the address from the client up to their limit,
// and once more.
const FILLED: readonly boolean[] = [
  ...Array.from({ length: PER_ADDRESS_AND_CLIENT }, () => true),
  false,
];

// Asks for the address from the client up to their limit, and once more,
// answering the answers, which are FILLED.
function fillPair(
  address: string,
  client: string,
  now: Date,
): Promise<boolean[]> {
  return askTimes(address, client, PER_ADDRESS_AND_CLIENT + 1, now);
}

function minutesLater(start: Date, minutes: number): Date {
  return new Date(start.getTime() + minutes * MS_PER_MINUTE);
}

describe("rate limits", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe("use_case_too_many_sign_in_requests", () => {
    test("allows three requests for an address from one client, then refuses", async () => {
      const now = new Date();
      const address = newAddress();
      const client = newClient();

      await expect(fillPair(address, client, now)).resolves.toStrictEqual(
        FILLED,
      );
      await expect(
        countSignInLinkRequest(address, newClient(), now),
      ).resolves.toBe(true);
      await expect(
        countSignInLinkRequest(newAddress(), client, now),
      ).resolves.toBe(true);
    });

    test("allows ten requests for an address from every client, not counting refused ones", async () => {
      const now = new Date();
      const address = newAddress();
      // Three clients' worth, each with one refused request, which doesn't
      // count against the address.
      const clients = Array.from({ length: FULL_CLIENTS }, newClient);

      await expect(
        Promise.all(clients.map((client) => fillPair(address, client, now))),
      ).resolves.toStrictEqual(clients.map(() => FILLED));

      const last = newClient();

      await expect(countSignInLinkRequest(address, last, now)).resolves.toBe(
        true,
      );
      await expect(countSignInLinkRequest(address, last, now)).resolves.toBe(
        false,
      );
      await expect(
        countSignInLinkRequest(address, newClient(), now),
      ).resolves.toBe(false);
    });

    test("allows twenty requests from one client, whatever the addresses", async () => {
      const now = new Date();
      const client = newClient();
      const addresses = Array.from({ length: PER_CLIENT }, newAddress);

      await expect(
        Promise.all(
          addresses.map((address) =>
            countSignInLinkRequest(address, client, now),
          ),
        ),
      ).resolves.toStrictEqual(addresses.map(() => true));
      await expect(
        countSignInLinkRequest(newAddress(), client, now),
      ).resolves.toBe(false);
      await expect(
        countSignInLinkRequest(newAddress(), newClient(), now),
      ).resolves.toBe(true);
    });
  });

  describe("use_case_too_many_sign_in_requests windows and addresses", () => {
    test("allows a request again once its limit's window has passed", async () => {
      const now = new Date();
      const address = newAddress();
      const client = newClient();

      await expect(fillPair(address, client, now)).resolves.toStrictEqual(
        FILLED,
      );

      const busyClient = newClient();
      await Promise.all(
        Array.from({ length: PER_CLIENT }, () =>
          countSignInLinkRequest(newAddress(), busyClient, now),
        ),
      );
      const afterAddressWait = minutesLater(now, ADDRESS_WINDOW_MINUTES);

      await expect(
        countSignInLinkRequest(address, client, afterAddressWait),
      ).resolves.toBe(true);
      await expect(
        countSignInLinkRequest(newAddress(), busyClient, afterAddressWait),
      ).resolves.toBe(false);
      await expect(
        countSignInLinkRequest(
          newAddress(),
          busyClient,
          minutesLater(now, CLIENT_WINDOW_MINUTES),
        ),
      ).resolves.toBe(true);
    });

    test("counts an address however it is typed", async () => {
      const now = new Date();
      const address = newAddress();
      const client = newClient();
      await askTimes(address, client, PER_ADDRESS_AND_CLIENT, now);

      await expect(
        countSignInLinkRequest(` ${address.toUpperCase()} `, client, now),
      ).resolves.toBe(false);
    });

    test("keeps no address in the table, only its HMAC keyed by SESSION_SECRET", async () => {
      const now = new Date();
      const address = newAddress();
      const client = newClient();
      await askTimes(address, client, PER_ADDRESS_AND_CLIENT, now);

      const naming = await getDb()
        .select({ key: rateLimits.key })
        .from(rateLimits)
        .where(like(rateLimits.key, `%${address}%`));

      expect(naming).toStrictEqual([]);

      vi.stubEnv("SESSION_SECRET", `${readSessionSecret()}-another`);

      await expect(countSignInLinkRequest(address, client, now)).resolves.toBe(
        true,
      );
    });
  });

  describe("endRateLimitWindowsFor", () => {
    test("with an address, ends the address's windows from every client, and no other address's", async () => {
      const now = new Date();
      const [hers, other] = [newAddress(), newAddress()];
      const client = newClient();

      await expect(fillPair(hers, client, now)).resolves.toStrictEqual(FILLED);
      await expect(fillPair(other, client, now)).resolves.toStrictEqual(FILLED);

      await endRateLimitWindowsFor({ address: hers });

      await expect(countSignInLinkRequest(hers, client, now)).resolves.toBe(
        true,
      );
      await expect(countSignInLinkRequest(other, client, now)).resolves.toBe(
        false,
      );
    });

    test("with a client, ends the client's windows for every address, and no other client's", async () => {
      const now = new Date();
      const address = newAddress();
      const [hers, other] = [newClient(), newClient()];

      await expect(fillPair(address, hers, now)).resolves.toStrictEqual(FILLED);
      await expect(fillPair(address, other, now)).resolves.toStrictEqual(
        FILLED,
      );

      await endRateLimitWindowsFor({ clientKey: hers });

      await expect(countSignInLinkRequest(address, hers, now)).resolves.toBe(
        true,
      );
      await expect(countSignInLinkRequest(address, other, now)).resolves.toBe(
        false,
      );
    });

    test("with both, ends only that address and client's window", async () => {
      const now = new Date();
      const [hers, other] = [newAddress(), newAddress()];
      const [herClient, otherClient] = [newClient(), newClient()];

      await expect(fillPair(hers, herClient, now)).resolves.toStrictEqual(
        FILLED,
      );
      await expect(fillPair(hers, otherClient, now)).resolves.toStrictEqual(
        FILLED,
      );
      await expect(fillPair(other, herClient, now)).resolves.toStrictEqual(
        FILLED,
      );

      await endRateLimitWindowsFor({ address: hers, clientKey: herClient });

      await expect(countSignInLinkRequest(hers, herClient, now)).resolves.toBe(
        true,
      );
      await expect(
        countSignInLinkRequest(hers, otherClient, now),
      ).resolves.toBe(false);
      await expect(countSignInLinkRequest(other, herClient, now)).resolves.toBe(
        false,
      );
    });
  });
});
