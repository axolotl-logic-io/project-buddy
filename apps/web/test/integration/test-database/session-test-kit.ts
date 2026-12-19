// The session of a server test: the cookies its request carries. The setup
// file (vitest.server-setup.ts) serves sessionCookies() as next/headers'
// `cookies()`, so src/server/auth/current-user.ts runs unmocked, and
// requestWithSession makes a route handler's request carry the same cookies.
// What code under test sets or deletes through `cookies()` is what later
// reads see. Each test starts signed out, with no cookies.
import type { cookies as nextCookies } from "next/headers";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
} from "@/server/auth/session-token.ts";
import { readSessionSecret } from "@/server/infrastructure/env.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";

type CookieStore = Awaited<ReturnType<typeof nextCookies>>;
type RequestCookie = NonNullable<ReturnType<CookieStore["get"]>>;
type SetCookieArgs = Parameters<CookieStore["set"]>;
type DeleteCookieArgs = Parameters<CookieStore["delete"]>;

class TestCookieStore implements CookieStore {
  readonly #cookies = new Map<string, RequestCookie>();

  get size(): number {
    return this.#cookies.size;
  }

  [Symbol.iterator](): MapIterator<[string, RequestCookie]> {
    return this.#cookies.entries();
  }

  get(cookie: string | RequestCookie): RequestCookie | undefined {
    return this.#cookies.get(nameOf(cookie));
  }

  getAll(cookie?: string | RequestCookie): RequestCookie[] {
    if (cookie === undefined) {
      return [...this.#cookies.values()];
    }
    const matching = this.get(cookie);
    if (matching === undefined) {
      return [];
    }
    return [matching];
  }

  has(name: string): boolean {
    return this.#cookies.has(name);
  }

  set(...args: SetCookieArgs): this {
    if (args.length === 1) {
      const [cookie] = args;
      this.#cookies.set(cookie.name, cookie);
    } else {
      const [name, value, options] = args;
      this.#cookies.set(name, { ...options, name, value });
    }
    return this;
  }

  delete(...[cookie]: DeleteCookieArgs): this {
    this.#cookies.delete(nameOf(cookie));
    return this;
  }

  toString(): string {
    return [...this.#cookies.values()]
      .map(({ name, value }) => `${name}=${value}`)
      .join("; ");
  }
}

function nameOf(cookie: string | { readonly name: string }): string {
  if (typeof cookie === "string") {
    return cookie;
  }
  return cookie.name;
}

let session: TestCookieStore | undefined;

// The server setup starts a fresh browser session for each test.
function beginTestSession(): void {
  session = new TestCookieStore();
}

function endTestSession(): void {
  session = undefined;
}

function testSession(): TestCookieStore {
  if (session === undefined) {
    throw new Error("The test session is only available during a server test");
  }
  return session;
}

// The cookie store that next/headers' `cookies()` returns in server tests.
function sessionCookies(): Promise<TestCookieStore> {
  return Promise.resolve(testSession());
}

// Signs user in, with a session token like the one signing in issues.
async function signIn(user: User): Promise<void> {
  const store = testSession();
  store.set({
    name: SESSION_COOKIE_NAME,
    value: await createSessionToken(user, readSessionSecret(), new Date()),
  });
}

// Gives the test user's session, signed properly but expired long ago.
async function lapsed(user: User): Promise<void> {
  const store = testSession();
  store.set({
    name: SESSION_COOKIE_NAME,
    value: await createSessionToken(user, readSessionSecret(), new Date(0)),
  });
}

// Signs the test out: its requests carry no session.
function signOut(): void {
  testSession().delete(SESSION_COOKIE_NAME);
}

// A request to url, as fetch would send it with init, that carries the
// test's cookies, session included, in its Cookie header.
function requestWithSession(url: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  const cookie = testSession().toString();
  if (cookie !== "") {
    headers.set("cookie", cookie);
  }
  return new Request(url, { ...init, headers });
}

export {
  beginTestSession,
  endTestSession,
  lapsed,
  requestWithSession,
  sessionCookies,
  signIn,
  signOut,
};
