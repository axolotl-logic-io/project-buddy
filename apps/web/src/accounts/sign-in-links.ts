// Emailed sign-in links. A link holds a random token, and the login_links
// table holds only the token's SHA-256, so the table alone signs no one in.
// A link signs in any number of times, on any device, until it expires
// SIGN_IN_LINK_LIFETIME_MINUTES after it was made, or until its user signs
// out everywhere (endEverySession deletes their links).

import { and, eq, gt, lte } from "drizzle-orm";
import { after } from "next/server";
import {
  hashToken,
  linkOrigin,
  newToken,
  TOKEN_FORMAT,
} from "@/accounts/emailed-link.ts";
import { countSignInLinkRequest } from "@/accounts/rate-limits.ts";
import { sendSignUpLink } from "@/accounts/sign-up-links.ts";
import {
  findUserByEmail,
  normalizeEmail,
  type User,
} from "@/accounts/users-store.ts";
import { clientKeyFromHeaders } from "@/auth/client-key.ts";
import type { SessionUser } from "@/auth/session-token.ts";
import { getDb, inTransaction } from "@/db/client.ts";
import { signInLinks, users } from "@/db/tables/users.ts";
import { EmailFailure, type EmailProblem } from "@/email/email-failure.ts";
import { sendEmail } from "@/email/send-email.ts";
import { signInLinkEmail } from "@/email/sign-in-link-email.ts";
import { withholdEmail } from "@/email/withheld-email.ts";
import { AppError } from "@/errors/app-error.ts";
import { logEmailFailure } from "@/errors/error-log.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { parseUserId } from "@/ids.ts";
import { SIGN_IN_DESTINATION_PARAMETER, SIGN_IN_LINK_PATH } from "@/routes.ts";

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
// deleted with it. Returns the token and its hash.
async function createSignInLink(
  userId: SessionUser["id"],
  now: Date,
): Promise<{ token: string; tokenHash: string }> {
  const token = newToken();
  const tokenHash = await hashToken(token);
  const expiresAt = new Date(
    now.getTime() + SIGN_IN_LINK_LIFETIME_MINUTES * MS_PER_MINUTE,
  );
  await withAppErrors("createSignInLink", () =>
    inTransaction(async (tx) => {
      await tx
        .delete(signInLinks)
        .where(
          and(eq(signInLinks.userId, userId), lte(signInLinks.expiresAt, now)),
        );
      await tx.insert(signInLinks).values({ tokenHash, userId, expiresAt });
    }),
  );
  return { token, tokenHash };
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

// A new sign-in link for the user, at origin, with its token's hash. With a
// destination, a local path (LOCAL_PATH), continuing signs her in and opens
// it instead of the home page.
async function newSignInLinkUrl(
  user: SessionUser["id"],
  origin: string,
  destination?: string | undefined,
): Promise<{ url: URL; tokenHash: string }> {
  const { token, tokenHash } = await createSignInLink(user, new Date());
  const url = new URL(SIGN_IN_LINK_PATH, origin);
  url.searchParams.set("token", token);
  if (destination !== undefined) {
    url.searchParams.set(SIGN_IN_DESTINATION_PARAMETER, destination);
  }
  return { url, tokenHash };
}

// Sends a normal, reusable sign-in link, which opens destination once
// continued, if given, reporting delivery failures to the caller.
async function sendSignInLink(
  user: User,
  origin: string,
  destination: string | undefined,
): Promise<void> {
  const { url, tokenHash } = await newSignInLinkUrl(
    user.id,
    origin,
    destination,
  );
  await sendEmail(
    signInLinkEmail({
      to: user.email,
      url: url.href,
      idempotencyKey: `login-link/${tokenHash}`,
    }),
  );
}

// Public sign-in deliberately reports no delivery or account information.
async function emailSignInLink(
  request: SignInLinkRequest,
  origin: string,
): Promise<void> {
  try {
    const user = await findUserByEmail(request.email);
    if (user === undefined) {
      await sendSignUpLink(request.email, origin);
    } else {
      await sendSignInLink(user, origin, request.destination);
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
async function requestSignInLink(request: SignInLinkRequest): Promise<void> {
  const address = normalizeEmail(request.email);
  const withinLimits = await countSignInLinkRequest(
    address,
    clientKeyFromHeaders(request.requestHeaders),
    new Date(),
  );
  if (!withinLimits) {
    after(() => withholdEmail(address));
    return;
  }
  const origin = linkOrigin(request.requestHeaders);
  after(() => emailSignInLink(request, origin));
}

// The user the token's link signs in, with whether continuing needs their
// name, as it does for an invited account, which continuing completes the
// sign-up of; or undefined if the token is not one the site made, or its
// link has expired or been deleted. Reads nothing for a token of the wrong
// form.
async function readSignInLinkUser(
  token: string,
  now: Date,
): Promise<(SessionUser & { readonly needsName: boolean }) | undefined> {
  if (!TOKEN_FORMAT.test(token)) {
    return undefined;
  }
  const tokenHash = await hashToken(token);
  const [row] = await withAppErrors("read sign-in link user", () =>
    getDb()
      .select({
        id: users.id,
        sessionEpoch: users.sessionEpoch,
        accountState: users.accountState,
      })
      .from(signInLinks)
      .innerJoin(users, eq(users.id, signInLinks.userId))
      .where(
        and(
          eq(signInLinks.tokenHash, tokenHash),
          gt(signInLinks.expiresAt, now),
        ),
      ),
  );
  const id = parseUserId(row?.id ?? "");
  if (row === undefined || id === undefined) {
    return undefined;
  }
  return {
    id,
    sessionEpoch: row.sessionEpoch,
    needsName: row.accountState === "invited",
  };
}

export type { SignInLinkRequest };
export { readSignInLinkUser, requestSignInLink, SIGN_IN_LINK_LIFETIME_MINUTES };
