// The session of a server test: the cookies its request carries. The setup
// file (vitest.server-setup.ts) serves sessionCookies() as next/headers'
// `cookies()`, so src/auth/current-user.ts runs unmocked, and
// requestWithSession makes a route handler's request carry the same cookies.
// What code under test sets or deletes through `cookies()` is what later
// reads see. Each test starts signed out, with no cookies.
import type { User } from "@/accounts/users-store.ts";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
} from "@/auth/session-token.ts";
import { readSessionSecret } from "@/env.ts";

// A cookie as `cookies().get` returns it.
interface TestCookie {
  readonly name: string;
  readonly value: string;
  // How long the browser keeps it, in seconds, as the code under test set
  // it; undefined for a cookie the test set itself.
  readonly maxAge?: number;
}

// The part of Next's cookie store that the app calls.
interface TestCookieStore {
  readonly get: (name: string) => TestCookie | undefined;
  readonly set: (cookie: TestCookie) => void;
  readonly delete: (name: string) => void;
}

interface TestSession {
  readonly cookies: Map<string, TestCookie>;
  readonly store: TestCookieStore;
}

function createTestSession(): TestSession {
  const cookies = new Map<string, TestCookie>();
  return {
    cookies,
    store: {
      get: (name: string): TestCookie | undefined => cookies.get(name),
      set: (cookie: TestCookie): void => {
        cookies.set(cookie.name, cookie);
      },
      delete: (name: string): void => {
        cookies.delete(name);
      },
    },
  };
}

let session: TestSession | undefined;

// The server setup starts a fresh browser session for each test.
function beginTestSession(): void {
  session = createTestSession();
}

function endTestSession(): void {
  session = undefined;
}

function testSession(): TestSession {
  if (session === undefined) {
    throw new Error("The test session is only available during a server test");
  }
  return session;
}

// The cookie store that next/headers' `cookies()` returns in server tests.
function sessionCookies(): Promise<TestCookieStore> {
  return Promise.resolve(testSession().store);
}

// Signs user in, with a session token like the one signing in issues.
async function signIn(user: User): Promise<void> {
  const { store } = testSession();
  store.set({
    name: SESSION_COOKIE_NAME,
    value: await createSessionToken(user, readSessionSecret(), new Date()),
  });
}

// Gives the test user's session, signed properly but expired long ago.
async function lapsed(user: User): Promise<void> {
  const { store } = testSession();
  store.set({
    name: SESSION_COOKIE_NAME,
    value: await createSessionToken(user, readSessionSecret(), new Date(0)),
  });
}

// Signs the test out: its requests carry no session.
function signOut(): void {
  testSession().store.delete(SESSION_COOKIE_NAME);
}

// A request to url, as fetch would send it with init, that carries the
// test's cookies, session included, in its Cookie header.
function requestWithSession(url: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  const cookie = [...testSession().cookies]
    .map(([name, { value }]) => `${name}=${value}`)
    .join("; ");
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
