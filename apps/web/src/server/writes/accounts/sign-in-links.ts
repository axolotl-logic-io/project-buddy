// Emailed sign-in links. A link holds a random token, and the login_links
// table holds only the token's SHA-256, so the table alone signs no one in.
// A link signs in any number of times, on any device, until it expires
// SIGN_IN_LINK_LIFETIME_MINUTES after it was made, or until its user signs
// out everywhere (endEverySession deletes their links).

import { and, eq, lte } from "drizzle-orm";
import { after } from "next/server";
import { clientKeyFromHeaders } from "@/server/auth/client-key.ts";
import { hashToken, linkOrigin, newToken } from "@/server/auth/emailed-link.ts";
import type { SessionUser } from "@/server/auth/session-token.ts";
import { lockAccountForWrite } from "@/server/infrastructure/db/account-write-lock.ts";
import { inTransaction } from "@/server/infrastructure/db/client.ts";
import { signInLinks } from "@/server/infrastructure/db/tables/users.ts";
import {
  EmailFailure,
  type EmailProblem,
} from "@/server/infrastructure/email/email-failure.ts";
import { sendEmail } from "@/server/infrastructure/email/send-email.ts";
import { signInLinkEmail } from "@/server/infrastructure/email/sign-in-link-email.ts";
import { withholdEmail } from "@/server/infrastructure/email/withheld-email.ts";
import { logEmailFailure } from "@/server/infrastructure/errors/error-log.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import { countSignInLinkRequest } from "@/server/writes/accounts/rate-limits.ts";
import { sendSignUpLink } from "@/server/writes/accounts/sign-up-links.ts";
import { findUserByEmail } from "@/server/writes/accounts/users-store.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import { AppError } from "@/shared/contracts/app-error.ts";
import { normalizeEmail } from "@/shared/domain/accounts/email.ts";
import { type Clock, systemNow } from "@/shared/domain/clock.ts";
import {
  SIGN_IN_DESTINATION_PARAMETER,
  SIGN_IN_LINK_PATH,
} from "@/shared/domain/routes.ts";

const MS_PER_MINUTE = 60_000;
const SIGN_IN_LINK_LIFETIME_MINUTES = 30;
interface SignInLinkRequest {
  readonly email: string;
  readonly requestHeaders: Headers;
  // A local path (LOCAL_PATH) that continuing from the link opens instead
  // of the home page, such as the timer link that sent them to sign in.
  readonly destination?: string | undefined;
}

// A new link for the user, saved as its token's hash, which works until
// SIGN_IN_LINK_LIFETIME_MINUTES from now. The user's expired links are
// deleted with it. Returns the token and its hash if the account still exists.
async function createSignInLink(
  userId: SessionUser["id"],
  now: Date,
): Promise<{ token: string; tokenHash: string } | undefined> {
  const token = newToken();
  const tokenHash = await hashToken(token);
  const expiresAt = new Date(
    now.getTime() + SIGN_IN_LINK_LIFETIME_MINUTES * MS_PER_MINUTE,
  );
  return withAppErrors("createSignInLink", () =>
    inTransaction(async (tx) => {
      if (!(await lockAccountForWrite(tx, userId))) {
        return;
      }
      await tx
        .delete(signInLinks)
        .where(
          and(eq(signInLinks.userId, userId), lte(signInLinks.expiresAt, now)),
        );
      await tx.insert(signInLinks).values({ tokenHash, userId, expiresAt });
      return { token, tokenHash };
    }),
  );
}

// What to log an unsent email as: the email's own problem, or, when the
// database failed before it, retryable if it was unreachable.
function unsentProblem(error: unknown): EmailProblem {
  if (error instanceof EmailFailure) {
    return error.problem;
  }
  if (error instanceof AppError && error.errorCase === "database-unreachable") {
    return "retryable";
  }
  return "our-bug";
}

// Sends a reusable sign-in link if the account still exists. Continuing
// from the link opens destination, a local path, when given.
async function sendSignInLink(
  user: User,
  origin: string,
  destination: string | undefined,
  clock: Clock,
): Promise<void> {
  const link = await createSignInLink(user.id, clock());
  if (link === undefined) {
    await withholdEmail(user.email);
    return;
  }
  const url = new URL(SIGN_IN_LINK_PATH, origin);
  url.searchParams.set("token", link.token);
  if (destination !== undefined) {
    url.searchParams.set(SIGN_IN_DESTINATION_PARAMETER, destination);
  }
  await sendEmail(
    signInLinkEmail({
      to: user.email,
      url: url.href,
      idempotencyKey: `login-link/${link.tokenHash}`,
    }),
  );
}

// Public sign-in deliberately reports no delivery or account information.
async function emailSignInLink(
  request: SignInLinkRequest,
  origin: string,
  clock: Clock,
): Promise<void> {
  try {
    const user = await findUserByEmail(request.email);
    if (user === undefined) {
      await sendSignUpLink(request.email, origin, clock);
    } else {
      await sendSignInLink(user, origin, request.destination, clock);
    }
  } catch (error) {
    logEmailFailure(unsentProblem(error), "send sign-in link", error);
  }
}

// Takes a request for a sign-in link. The request counts against the rate
// limits now, so a storage failure throws its AppError for the form to
// show. After the response is sent, the link is made and emailed if the
// request is within the limits, or the email is withheld if not, so the
// response takes as long whether or not the address has an account, and
// reveals neither that nor the limits.
async function requestSignInLink(
  request: SignInLinkRequest,
  clock: Clock = systemNow,
): Promise<void> {
  const address = normalizeEmail(request.email);
  const withinLimits = await countSignInLinkRequest(
    address,
    clientKeyFromHeaders(request.requestHeaders),
    clock(),
  );
  if (!withinLimits) {
    after(() => withholdEmail(address));
    return;
  }
  const origin = linkOrigin(request.requestHeaders);
  after(() => emailSignInLink(request, origin, clock));
}

export type { SignInLinkRequest };
export { requestSignInLink, SIGN_IN_LINK_LIFETIME_MINUTES };
