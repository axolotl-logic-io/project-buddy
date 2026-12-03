// use-cases/accounts.md: signing in by an emailed link, on this device or
// another, and what happens to a link that is late or used again. Another
// device is a browser from newDevice, which shares nothing with the test's.

import { expect } from "@playwright/test";
import { SESSION_COOKIE_NAME } from "@/auth/session-token.ts";
import { emailSender } from "@/email/email-message.ts";
import {
  HOME_PATH,
  SIGN_IN_DESTINATION_PARAMETER,
  SIGN_IN_PATH,
} from "@/routes.ts";
import { LINK_PAGE_COPY, LOGIN_COPY } from "@/ui/copy/login.ts";
import { QUESTS_COPY } from "@/ui/copy/quests.ts";
import { emailsTo } from "../support/email/outbox-files.ts";
import { test } from "../support/playwright/fixtures.ts";
import { named } from "../support/stable/named.ts";
import { click, fill, open } from "../support/stable/playwright.ts";
import { signInLinkIn, waitForEmailsTo } from "./outbox.ts";
import { expireSignInLinksOf } from "./sign-in-clock.ts";
import {
  askForSignInLink,
  continueSignIn,
  expectSignedInFor30Days,
  newSignInLink,
  signInByLink,
} from "./sign-in-pages.ts";

const COMPLETE_PAGE_REQUEST = /\/complete-page$/u;

test.describe("sign-in links", () => {
  test("use_case_sign_in_by_link", {
    tag: ["@product-outcome", "@webkit"],
  }, async ({ account, newAddress, newDevice, page, testData }) => {
    const quest = await testData.quest();

    await test.step("she asks for a link, and an email holds it", async () => {
      await askForSignInLink(page, account.email);

      const [email] = await waitForEmailsTo(account.email, 1);
      expect(email?.from).toBe(emailSender());
    });

    const device = await newDevice();
    const phone = await device.newPage();
    const [email] = await emailsTo(account.email);
    const link = signInLinkIn(email);

    await test.step("opening the link alone signs no one in", async () => {
      await open(phone, link);

      await expect(phone.getByText(LINK_PAGE_COPY.intro)).toBeVisible();
      const cookies = await device.cookies();
      expect(cookies.map((cookie) => cookie.name)).not.toContain(
        SESSION_COOKIE_NAME,
      );
    });

    await test.step("continuing on another device signs her in there for 30 days", async () => {
      await click(phone.getByRole(...named("button", LINK_PAGE_COPY.continue)));

      await expect(phone).toHaveURL(HOME_PATH);
      await expectSignedInFor30Days(device);
      await open(phone, "/quests");
      // By role: while the page refreshes after loading, Next keeps a hidden
      // copy of the list, which a text match finds too.
      // Exact: Continue also links to the quest, labelled with its name.
      await expect(phone.getByRole(...named("link", quest.name))).toBeVisible();
    });

    await test.step("an address with no account gets the same answer and a sign-up link", async () => {
      await askForSignInLink(page, newAddress);
      const [signupEmail] = await waitForEmailsTo(newAddress, 1);
      expect(() => signInLinkIn(signupEmail)).not.toThrow();
    });
  });

  test.describe("use_case_sign_in_by_link", () => {
    for (const { name, javaScriptEnabled, options } of [
      {
        name: "with JavaScript",
        javaScriptEnabled: true,
        options: {},
      },
      {
        name: "without JavaScript",
        javaScriptEnabled: false,
        options: { state: "server" },
      },
    ] as const) {
      test.describe(`sign-in ${name}`, () => {
        test.use({ javaScriptEnabled });

        test("the emailed sign-in link includes the requested page", {
          tag: ["@product-outcome", "@webkit"],
        }, async ({ account, page }) => {
          const destination = "/quests";
          const query = new URLSearchParams({
            [SIGN_IN_DESTINATION_PARAMETER]: destination,
          });
          await open(page, `${SIGN_IN_PATH}?${query.toString()}`, options);
          const field = page.getByRole(
            ...named("textbox", LOGIN_COPY.emailLabel),
          );
          await fill(field, account.email, options);
          await click(
            page.getByRole(...named("button", LOGIN_COPY.send)),
            options,
          );
          const [email] = await waitForEmailsTo(account.email, 1);
          const link = new URL(signInLinkIn(email));
          expect(link.searchParams.get(SIGN_IN_DESTINATION_PARAMETER)).toBe(
            destination,
          );
        });
      });
    }

    test.describe("complete page without JavaScript", () => {
      test.use({ javaScriptEnabled: false });

      test("the sign-in form waits for the complete page", {
        tag: ["@navigation-context", "@webkit"],
      }, async ({ page }) => {
        // Cancel the first refresh so both browsers keep the outgoing document
        // available for inspection. The next visit follows the refresh.
        await page.route(
          COMPLETE_PAGE_REQUEST,
          (route) => route.abort("aborted"),
          {
            times: 1,
          },
        );
        const field = page.getByRole(
          ...named("textbox", LOGIN_COPY.emailLabel),
        );
        const loaded = page.waitForEvent("load");
        const canceled = page.waitForEvent("requestfailed", (request) =>
          request.url().endsWith("/complete-page"),
        );
        await Promise.all([
          open(page, SIGN_IN_PATH, { state: "server", waitUntil: "commit" }),
          loaded,
          canceled,
        ]);
        await expect(field).toBeHidden();

        await open(page, SIGN_IN_PATH, { state: "server" });
        await expect(field).toBeVisible();
      });
    });
  });

  test("use_case_sign_in_link_reused", {
    tag: ["@product-outcome", "@webkit"],
  }, async ({ account, context, newDevice, page }) => {
    const link = await newSignInLink(page, account.email);
    await continueSignIn(page, link);

    await test.step("the same link signs her in on another device", async () => {
      const device = await newDevice();
      const phone = await device.newPage();

      await continueSignIn(phone, link);

      await expectSignedInFor30Days(device);
    });

    await test.step("the first browser stays signed in", async () => {
      await open(page, "/quests");

      await expect(page).toHaveURL("/quests");
    });

    await test.step("it signs her in again in the same browser after signing out", async () => {
      await context.clearCookies({ name: SESSION_COOKIE_NAME });
      await open(page, "/quests", { destinationUrl: "/login" });
      await expect(page).toHaveURL("/login");

      await continueSignIn(page, link);

      await open(page, "/quests");
      await expect(
        page.getByRole(...named("heading", QUESTS_COPY.heading, { level: 1 })),
      ).toBeVisible();
    });
  });

  test("use_case_sign_in_link_expired", {
    tag: ["@feedback-recovery", "@webkit"],
  }, async ({ account, page }) => {
    const link = await newSignInLink(page, account.email);

    await test.step("a late link says it has expired, with a way to log in", async () => {
      await expireSignInLinksOf(account.id);
      await open(page, link);

      await expect(page.getByText(LINK_PAGE_COPY.expired)).toBeVisible();
      await expect(
        page.getByRole(...named("button", LINK_PAGE_COPY.continue)),
      ).toHaveCount(0);
    });

    await test.step("she is still signed out", async () => {
      await open(page, "/quests", { destinationUrl: "/login" });

      await expect(page).toHaveURL("/login");
    });

    await test.step("a link that expires while its page is open says so on continuing", async () => {
      const fresh = await newSignInLink(page, account.email);
      await open(page, fresh);
      await expireSignInLinksOf(account.id);

      await click(page.getByRole(...named("button", LINK_PAGE_COPY.continue)));

      await expect(page.getByText(LINK_PAGE_COPY.expired)).toBeVisible();
    });

    await test.step("a new link from the sign-in page signs her in", async () => {
      await click(page.getByRole(...named("link", LINK_PAGE_COPY.logIn)));
      await expect(page).toHaveURL("/login");

      await signInByLink(page, account.email);

      await open(page, "/quests");
      await expect(page).toHaveURL("/quests");
    });
  });
});
