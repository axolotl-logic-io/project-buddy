import { continueSignInAction } from "@/actions/accounts/continue-sign-in.ts";
import { endRateLimitWindowsFor } from "@/server/writes/accounts/rate-limits.ts";
import { requestSignInLink } from "@/server/writes/accounts/sign-in-links.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import { type Clock, systemNow } from "@/shared/domain/clock.ts";
import { HOME_PATH } from "@/shared/domain/routes.ts";
import {
  emailsTo,
  type OutboxEmail,
} from "../../support/email/outbox-files.ts";
import { afterTasksDone } from "./after-test-kit.ts";
import { expectRedirect } from "./navigation-test-kit.ts";

const SITE = "http://localhost:3494";
const SIGN_IN_LINK = /https?:\/\/\S+\/login\/link\?token=[\w-]+/u;

// Observes the email caused by one request. Repeated requests can share a
// timestamp, so compare the message text, which contains the new link.
async function emailSentTo(
  address: string,
  send: () => Promise<unknown>,
): Promise<OutboxEmail> {
  const before = new Set((await emailsTo(address)).map(({ text }) => text));
  await send();
  await afterTasksDone();
  const added = (await emailsTo(address)).filter(
    ({ text }) => !before.has(text),
  );
  const [message] = added;
  if (message === undefined || added.length !== 1) {
    throw new Error(
      `Expected one new email to ${address}, found ${added.length}`,
    );
  }
  return message;
}

function emailLinkToken(message: OutboxEmail): string {
  const [url] = SIGN_IN_LINK.exec(message.text) ?? [];
  if (url === undefined) {
    throw new Error(`No sign-in link was emailed to ${message.to}`);
  }
  return new URL(url).searchParams.get("token") ?? "";
}

// Requests a sign-in link and reads its token from the delivered email.
async function emailedLoginToken(
  user: User,
  clock: Clock = systemNow,
): Promise<string> {
  const clientKey = `login-link-${crypto.randomUUID()}`;
  try {
    const message = await emailSentTo(user.email, () =>
      requestSignInLink(
        {
          email: user.email,
          requestHeaders: new Headers({
            origin: SITE,
            "x-forwarded-for": clientKey,
          }),
        },
        clock,
      ),
    );
    return emailLinkToken(message);
  } finally {
    await endRateLimitWindowsFor({ clientKey });
  }
}

// Continues signing in with the link's token, which lands on Quests.
async function continueSignIn(token: string): Promise<void> {
  const form = new FormData();
  form.set("token", token);
  form.set("name", "Mabel");
  await expectRedirect(() => continueSignInAction(form), HOME_PATH);
}

export { continueSignIn, emailedLoginToken, emailLinkToken, emailSentTo };
