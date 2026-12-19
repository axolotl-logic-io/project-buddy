// For tests of pages, Server Actions and routes: a stand-in for
// current-user.ts, which a test file mounts with
//   vi.mock("@/server/auth/current-user.ts", () => import("./current-user-test-kit.ts"));
// and resets with signInAs(SIGNED_IN_USER) before each test. Both functions
// answer with the user it signed in; signOut() leaves currentUser answering
// undefined and requireUser throwing, as the real one redirects.

import { vi } from "vitest";
import type * as currentUserModule from "@/server/auth/current-user.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import { userIdFixture } from "../../support/id-fixtures.ts";

// The signed-in user for browser fixtures.
const SIGNED_IN_USER: User = {
  id: userIdFixture("7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d"),
  email: "fox@example.com",
  role: "user",
  sessionEpoch: 0,
  name: undefined,
  accountState: "signed_up",
  timeZone: "UTC",
};

// What requireUser throws for a signed-out request, as redirect() would.
const SIGNED_OUT_REDIRECT = "NEXT_REDIRECT to the sign-in page";

const currentUser = vi.fn<typeof currentUserModule.currentUser>();
const requireUser = vi.fn<typeof currentUserModule.requireUser>();

function signInAs(user: User): void {
  currentUser.mockResolvedValue(user);
  requireUser.mockResolvedValue(user);
}

function signOut(): void {
  currentUser.mockResolvedValue(undefined);
  requireUser.mockRejectedValue(new Error(SIGNED_OUT_REDIRECT));
}

export {
  currentUser,
  requireUser,
  SIGNED_IN_USER,
  SIGNED_OUT_REDIRECT,
  signInAs,
  signOut,
};
